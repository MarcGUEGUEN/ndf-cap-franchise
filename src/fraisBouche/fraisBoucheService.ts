// src/fraisBouche/fraisBoucheService.ts
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  getDoc,
  query,
  orderBy,
  limit,
  Timestamp,
  updateDoc,
} from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { db, storage } from "../firebase/firebaseConfig";

export type FraisBoucheStatus = "ENREGISTRE" | "SOUMIS" | "APPROUVE" | "PAYE";

export type FraisBouche = {
  id: string;
  date: Date;
  missionId: string;
  missionLibelle: string;

  montantHt: number;
  montantTva: number;
  montantTtc: number;

  nbParticipants: number;
  participants: string[];

  justificatifsUrls: string[];

  statut: FraisBoucheStatus;
  dateCreation: Date | null;
  dateMaj: Date | null;
};

export type CreateFraisBoucheInput = {
  date: Date;
  missionId: string;
  missionLibelle: string;

  montantHt: number;
  montantTva: number;
  montantTtc: number;

  nbParticipants: number;
  participants: string[];

  // local file:// ... OU https://...
  justificatifsUris?: string[];
};

const COLLECTION = "fraisBouche";

/* =======================
   URSSAF - plafonds repas
   Collection: plafondsRepas/{annee}
   Champs: annee (number), plafondRestaurantTtc (number)
======================= */

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

function toNum_(v: any): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Retourne le plafond "repas au restaurant" (TTC) pour une année.
 * Si l'année n'existe pas, retourne le plafond le plus récent connu.
 */
async function fetchPlafondRestaurantTtcForYear(annee: number): Promise<{ annee: number; plafondRestaurantTtc: number }> {
  const col = collection(db, "plafondsRepas");

  // 1) tentative directe sur l'année demandée
  const directRef = doc(db, "plafondsRepas", String(annee));
  const directSnap = await getDoc(directRef);
  if (directSnap.exists()) {
    const d: any = directSnap.data();
    const plafond = toNum_(d.plafondRestaurantTtc ?? d.plafondTtc ?? d.plafond ?? 0);
    const y = toNum_(d.annee ?? annee);
    if (plafond > 0) return { annee: y, plafondRestaurantTtc: plafond };
  }

  // 2) fallback: dernier plafond connu (annee DESC)
  const qLast = query(col, orderBy("annee", "desc"), limit(1));
  const snap = await getDocs(qLast);

  if (!snap.empty) {
    const docSnap = snap.docs[0];
    const d: any = docSnap.data();
    const plafond = toNum_(d.plafondRestaurantTtc ?? d.plafondTtc ?? d.plafond ?? 0);
    const y = toNum_(d.annee ?? Number(docSnap.id) ?? 0);
    if (plafond > 0) return { annee: y, plafondRestaurantTtc: plafond };
  }

  throw new Error(`Plafond URSSAF introuvable (collection plafondsRepas vide).`);
}

/**
 * Applique la règle URSSAF :
 * - 1 participant => plafond "repas au restaurant" TTC
 *    si TTC > plafond, on cappe TTC et on recalcul HT/TVA au prorata du ticket.
 * - plusieurs participants => repas d'affaires => pas de plafond
 */
async function applyUrssafPlafondIfNeeded(input: CreateFraisBoucheInput): Promise<{
  montantHt: number;
  montantTva: number;
  montantTtc: number;
  plafondApplique: boolean;
  plafondAnneeUtilisee?: number;
}> {
  const htIn = toNum_(input.montantHt);
  const tvaIn = toNum_(input.montantTva);
  let ttcIn = toNum_(input.montantTtc);

  if (ttcIn <= 0 && (htIn > 0 || tvaIn > 0)) ttcIn = htIn + tvaIn;
  if (ttcIn <= 0) {
    throw new Error("Montant TTC invalide (<= 0).");
  }

  // Plusieurs participants => pas de plafond
  if ((input.nbParticipants ?? 0) >= 2) {
    return {
      montantHt: round2(htIn),
      montantTva: round2(tvaIn),
      montantTtc: round2(ttcIn),
      plafondApplique: false,
    };
  }

  // 1 participant => plafond URSSAF "repas au restaurant"
  const year = input.date.getFullYear();
  const { annee: usedYear, plafondRestaurantTtc } = await fetchPlafondRestaurantTtcForYear(year);

  // si TTC <= plafond => rien à faire
  if (ttcIn <= plafondRestaurantTtc || plafondRestaurantTtc <= 0) {
    return {
      montantHt: round2(htIn),
      montantTva: round2(tvaIn),
      montantTtc: round2(ttcIn),
      plafondApplique: false,
      plafondAnneeUtilisee: usedYear,
    };
  }

  // TTC > plafond => cap + prorata HT/TVA
  const ttcNew = round2(plafondRestaurantTtc);

  // Si on a HT/TVA, on prorate. Sinon, on met TVA=0 et HT=TTC.
  if (htIn > 0 || tvaIn > 0) {
    const ratio = ttcNew / ttcIn;
    const htNew = round2(htIn * ratio);
    const tvaNew = round2(tvaIn * ratio);

    // petit ajustement pour cohérence HT+TVA = TTC (évite 0,01 d'écart)
    const sum = round2(htNew + tvaNew);
    const delta = round2(ttcNew - sum);

    return {
      montantHt: round2(htNew + delta),
      montantTva: tvaNew,
      montantTtc: ttcNew,
      plafondApplique: true,
      plafondAnneeUtilisee: usedYear,
    };
  }

  return {
    montantHt: ttcNew,
    montantTva: 0,
    montantTtc: ttcNew,
    plafondApplique: true,
    plafondAnneeUtilisee: usedYear,
  };
}

/* =======================
   STORAGE
======================= */

function isRemoteHttp(u?: string | null) {
  return !!u && (u.startsWith("http://") || u.startsWith("https://"));
}

async function uriToBlob(uri: string): Promise<Blob> {
  const res = await fetch(uri);
  if (!res.ok) throw new Error(`Impossible de lire l'URI: ${uri}`);
  return await res.blob();
}

function safeFileName(name: string) {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .slice(0, 80);
}

async function uploadJustificatifToStorage(params: {
  fraisId: string;
  index: number;
  uri: string;
}) {
  const { fraisId, index, uri } = params;

  const blob = await uriToBlob(uri);

  const extGuess = uri.toLowerCase().includes(".png")
    ? "png"
    : uri.toLowerCase().includes(".jpg") || uri.toLowerCase().includes(".jpeg")
    ? "jpg"
    : "jpg";

  const filename = `${Date.now()}_${index}.${extGuess}`;
  const path = `fraisBouche/${safeFileName(fraisId)}/${filename}`;

  const storageRef = ref(storage, path);
  await uploadBytes(storageRef, blob, {
    contentType: extGuess === "png" ? "image/png" : "image/jpeg",
  });

  return await getDownloadURL(storageRef);
}

async function normalizeAndUploadJustifs(fraisId: string, uris: string[]): Promise<string[]> {
  const cleaned = uris.filter(Boolean);
  const uniq = Array.from(new Set(cleaned));

  const out: string[] = [];
  for (let i = 0; i < uniq.length; i++) {
    const u = uniq[i];
    if (isRemoteHttp(u)) out.push(u);
    else out.push(await uploadJustificatifToStorage({ fraisId, index: i, uri: u }));
  }
  return out;
}

/* =======================
   CRUD
======================= */

export async function fetchFraisBouche(): Promise<FraisBouche[]> {
  const refCol = collection(db, COLLECTION);
  const snap = await getDocs(refCol);

  const list: FraisBouche[] = [];

  snap.forEach((docSnap) => {
    const d = docSnap.data() as any;

    const montantHt = typeof d.montantHt === "number" ? d.montantHt : d.montantHT ?? 0;
    const montantTva = typeof d.montantTva === "number" ? d.montantTva : d.montantTVA ?? 0;
    const montantTtc = typeof d.montantTtc === "number" ? d.montantTtc : d.montantTTC ?? 0;

    let justificatifsUrls: string[] = Array.isArray(d.justificatifsUrls) ? d.justificatifsUrls : [];
    if (justificatifsUrls.length === 0) {
      const legacy: string[] = [];
      if (typeof d.rectoImageUri === "string" && d.rectoImageUri) legacy.push(d.rectoImageUri);
      if (typeof d.versoImageUri === "string" && d.versoImageUri) legacy.push(d.versoImageUri);
      justificatifsUrls = legacy;
    }

    list.push({
      id: docSnap.id,
      date: d.date?.toDate?.() ?? new Date(),
      missionId: d.missionId ?? "",
      missionLibelle: d.missionLibelle ?? "",

      montantHt: toNum_(montantHt),
      montantTva: toNum_(montantTva),
      montantTtc: toNum_(montantTtc),

      nbParticipants: d.nbParticipants ?? 0,
      participants: Array.isArray(d.participants) ? d.participants : [],

      justificatifsUrls,

      statut: (d.statut as FraisBoucheStatus) ?? "ENREGISTRE",
      dateCreation: d.dateCreation?.toDate?.() ?? null,
      dateMaj: d.dateMaj?.toDate?.() ?? null,
    });
  });

  const statusOrder: Record<FraisBoucheStatus, number> = {
    ENREGISTRE: 1,
    SOUMIS: 2,
    APPROUVE: 3,
    PAYE: 4,
  };

  list.sort((a, b) => {
    if (a.statut !== b.statut) return statusOrder[a.statut] - statusOrder[b.statut];
    return b.date.getTime() - a.date.getTime();
  });

  return list;
}

export async function createFraisBouche(input: CreateFraisBoucheInput): Promise<void> {
  const now = new Date();

  // ✅ applique plafond URSSAF si besoin
  const adj = await applyUrssafPlafondIfNeeded(input);

  // 1) créer doc d’abord pour avoir un id => utile pour le path Storage
  const draft: any = {
    date: Timestamp.fromDate(input.date),
    missionId: input.missionId,
    missionLibelle: input.missionLibelle,

    montantHt: adj.montantHt,
    montantTva: adj.montantTva,
    montantTtc: adj.montantTtc,

    nbParticipants: input.nbParticipants,
    participants: input.participants,

    justificatifsUrls: [] as string[],

    // optionnel: trace audit (ne gêne rien)
    urssafPlafondApplique: adj.plafondApplique,
    urssafPlafondAnnee: adj.plafondAnneeUtilisee ?? null,

    statut: "ENREGISTRE" as FraisBoucheStatus,
    dateCreation: Timestamp.fromDate(now),
    dateMaj: Timestamp.fromDate(now),
  };

  const docRef = await addDoc(collection(db, COLLECTION), draft);

  // 2) upload éventuel + update
  const uris = input.justificatifsUris ?? [];
  if (uris.length > 0) {
    const urls = await normalizeAndUploadJustifs(docRef.id, uris);
    await updateDoc(docRef, {
      justificatifsUrls: urls,
      dateMaj: Timestamp.fromDate(new Date()),
      rectoImageUri: null,
      versoImageUri: null,
    } as any);
  }
}

export async function updateFraisBouche(id: string, input: CreateFraisBoucheInput): Promise<void> {
  const refDoc = doc(db, COLLECTION, id);

  // ✅ applique plafond URSSAF si besoin
  const adj = await applyUrssafPlafondIfNeeded(input);

  const uris = input.justificatifsUris ?? [];
  const urls = uris.length > 0 ? await normalizeAndUploadJustifs(id, uris) : [];

  const data: any = {
    date: Timestamp.fromDate(input.date),
    missionId: input.missionId,
    missionLibelle: input.missionLibelle,

    montantHt: adj.montantHt,
    montantTva: adj.montantTva,
    montantTtc: adj.montantTtc,

    nbParticipants: input.nbParticipants,
    participants: input.participants,

    justificatifsUrls: urls,

    // optionnel: trace audit
    urssafPlafondApplique: adj.plafondApplique,
    urssafPlafondAnnee: adj.plafondAnneeUtilisee ?? null,

    dateMaj: Timestamp.fromDate(new Date()),

    rectoImageUri: null,
    versoImageUri: null,
  };

  await updateDoc(refDoc, data);
}

export async function updateFraisBoucheStatut(id: string, statut: FraisBoucheStatus) {
  const refDoc = doc(db, COLLECTION, id);
  await updateDoc(refDoc, {
    statut,
    dateMaj: Timestamp.fromDate(new Date()),
  });
}

export async function deleteFraisBouche(id: string) {
  const refDoc = doc(db, COLLECTION, id);
  await deleteDoc(refDoc);
}
