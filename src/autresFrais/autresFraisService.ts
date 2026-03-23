// src/autresFrais/autresFraisService.ts
import { db, storage } from "../firebase/firebaseConfig";
import {
  collection,
  addDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  doc,
  query,
  orderBy,
  Timestamp,
} from "firebase/firestore";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";

export type AutreFraisStatus = "ENREGISTRE" | "SOUMIS" | "APPROUVE" | "PAYE";

export interface AutreFrais {
  id: string;
  date: Date;
  missionId: string;
  missionLibelle: string;
  motif: string;
  montantHt: number;
  montantTva: number;
  montantTtc: number;
  statut: AutreFraisStatus;

  // ✅ nouveau champ (https://... accessibles partout)
  justificatifsUrls?: string[];

  // (compat rétro si vieux docs)
  factureImageUrls?: string[];

  dateCreation?: Date | null;
  dateMaj?: Date | null;
}

type AutreFraisCreateInput = {
  date: Date;
  missionId: string;
  missionLibelle: string;
  motif: string;
  montantHt: number;
  montantTva: number;
  montantTtc: number;

  // URIs locales (ImagePicker)
  justificatifsUris?: string[];
};

type AutreFraisUpdateInput = {
  date?: Date;
  missionId?: string;
  missionLibelle?: string;
  motif?: string;
  montantHt?: number;
  montantTva?: number;
  montantTtc?: number;
  statut?: AutreFraisStatus;

  // si fourni, on remplace les justificatifs
  justificatifsUris?: string[];
};

const COLLECTION = "autresFrais";

// ---------- Upload vers Firebase Storage ----------
async function uploadJustificatifs(
  fraisId: string,
  localUris: string[]
): Promise<string[]> {
  const urls: string[] = [];

  for (let index = 0; index < localUris.length; index++) {
    const uri = localUris[index];

    try {
      const resp = await fetch(uri);
      const blob = await resp.blob();

      const storageRef = ref(
        storage,
        `${COLLECTION}/${fraisId}/justificatif_${index + 1}.jpg`
      );

      await uploadBytes(storageRef, blob);
      const downloadUrl = await getDownloadURL(storageRef);
      urls.push(downloadUrl);
    } catch (e) {
      console.error("Erreur upload justificatif", e);
    }
  }

  return urls;
}

// ---------- CRUD ----------
export async function fetchAutresFrais(): Promise<AutreFrais[]> {
  const colRef = collection(db, COLLECTION);
  const q = query(colRef, orderBy("date", "desc"));
  const snap = await getDocs(q);

  const list: AutreFrais[] = [];
  snap.forEach((docSnap) => {
    const d = docSnap.data() as any;

    // ✅ nouveau champ prioritaire, fallback sur ancien
    const justificatifsUrls: string[] =
      Array.isArray(d.justificatifsUrls) && d.justificatifsUrls.length > 0
        ? d.justificatifsUrls
        : Array.isArray(d.factureImageUrls)
        ? d.factureImageUrls
        : [];

    list.push({
      id: docSnap.id,
      date: d.date?.toDate?.() ?? new Date(),
      missionId: d.missionId,
      missionLibelle: d.missionLibelle,
      motif: d.motif,
      montantHt: d.montantHt ?? 0,
      montantTva: d.montantTva ?? 0,
      montantTtc: d.montantTtc ?? 0,
      statut: (d.statut as AutreFraisStatus) ?? "ENREGISTRE",
      justificatifsUrls,
      // conserve la lecture old si tu en as besoin pour debug
      factureImageUrls: d.factureImageUrls ?? [],
      dateCreation: d.dateCreation?.toDate?.() ?? null,
      dateMaj: d.dateMaj?.toDate?.() ?? null,
    });
  });

  const statusOrder: Record<AutreFraisStatus, number> = {
    ENREGISTRE: 1,
    SOUMIS: 2,
    APPROUVE: 3,
    PAYE: 4,
  };

  return [...list].sort((a, b) => {
    const sa = statusOrder[a.statut] ?? 999;
    const sb = statusOrder[b.statut] ?? 999;
    if (sa !== sb) return sa - sb;

    const ta = a.date?.getTime?.() ?? 0;
    const tb = b.date?.getTime?.() ?? 0;
    return tb - ta;
  });
}

export async function createAutreFrais(input: AutreFraisCreateInput) {
  const colRef = collection(db, COLLECTION);
  const now = new Date();

  const baseData: any = {
    date: Timestamp.fromDate(input.date),
    missionId: input.missionId,
    missionLibelle: input.missionLibelle,
    motif: input.motif,
    montantHt: input.montantHt,
    montantTva: input.montantTva,
    montantTtc: input.montantTtc,
    statut: "ENREGISTRE" as AutreFraisStatus,

    // ✅ nouveau champ
    justificatifsUrls: [],

    dateCreation: Timestamp.fromDate(now),
    dateMaj: Timestamp.fromDate(now),
  };

  const docRef = await addDoc(colRef, baseData);

  if (input.justificatifsUris && input.justificatifsUris.length > 0) {
    const urls = await uploadJustificatifs(docRef.id, input.justificatifsUris);
    if (urls.length > 0) {
      await updateDoc(docRef, {
        justificatifsUrls: urls,
        dateMaj: Timestamp.fromDate(new Date()),
      });
    }
  }

  return docRef.id;
}

export async function updateAutreFrais(id: string, input: AutreFraisUpdateInput) {
  const docRef = doc(db, COLLECTION, id);
  const patch: any = {};

  if (input.date) patch.date = Timestamp.fromDate(input.date);
  if (input.missionId !== undefined) patch.missionId = input.missionId;
  if (input.missionLibelle !== undefined) patch.missionLibelle = input.missionLibelle;
  if (input.motif !== undefined) patch.motif = input.motif;
  if (input.montantHt !== undefined) patch.montantHt = input.montantHt;
  if (input.montantTva !== undefined) patch.montantTva = input.montantTva;
  if (input.montantTtc !== undefined) patch.montantTtc = input.montantTtc;
  if (input.statut !== undefined) patch.statut = input.statut;

  if (Object.keys(patch).length > 0) {
    patch.dateMaj = Timestamp.fromDate(new Date());
    await updateDoc(docRef, patch);
  }

  // si on reçoit des URIs locales, on remplace les justificatifs
  if (input.justificatifsUris && input.justificatifsUris.length > 0) {
    const urls = await uploadJustificatifs(id, input.justificatifsUris);
    if (urls.length > 0) {
      await updateDoc(docRef, {
        justificatifsUrls: urls,
        dateMaj: Timestamp.fromDate(new Date()),
      });
    }
  }
}

export async function deleteAutreFrais(id: string) {
  const docRef = doc(db, COLLECTION, id);
  await deleteDoc(docRef);
}
