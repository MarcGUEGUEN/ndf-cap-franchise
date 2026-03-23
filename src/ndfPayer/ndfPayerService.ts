// src/ndfPayer/ndfPayerService.ts
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
  orderBy,
  getDocs,
  updateDoc,
  Timestamp,
} from "firebase/firestore";

import { db } from "../firebase/firebaseConfig";

/**
 * Lite = utilisé par l'écran payer (liste des notes approuvées)
 */
export type NoteDeFraisLite = {
  id: string;
  numero?: string;
  libelle: string;
  montantTtc?: number;
  dateSoumission?: any;
  statut?: string;
  recuPdfUrl?: string | null;
};

export function listenNotesApprouvees(
  onData: (items: NoteDeFraisLite[]) => void,
  onError?: (err: any) => void
) {
  const colRef = collection(db, "notesDeFrais");
  const qRef = query(
    colRef,
    where("statut", "==", "APPROUVEE"),
    orderBy("dateSoumission", "desc")
  );

  return onSnapshot(
    qRef,
    (snap) => {
      const list: NoteDeFraisLite[] = [];
      snap.forEach((d) => {
        const data: any = d.data();
        list.push({
          id: d.id,
          numero: data?.numero,
          libelle: String(data?.libelle ?? "Sans libellé"),
          montantTtc: typeof data?.montantTtc === "number" ? data.montantTtc : 0,
          dateSoumission: data?.dateSoumission,
          statut: data?.statut,
          recuPdfUrl: data?.recuPdfUrl ? String(data.recuPdfUrl) : null,
        });
      });
      onData(list);
    },
    (err) => onError?.(err)
  );
}

/**
 * Payer une note :
 * - notesDeFrais.statut => "PAYEE"
 * - tous les frais liés (frais.noteDeFraisId == noteId) => "PAYE"
 * - les sources liées (via frais.sourceType/sourceId) => "PAYE"
 */
export async function payerNoteDeFrais(noteId: string) {
  if (!noteId) throw new Error("noteId manquant");

  const nowTs = Timestamp.fromDate(new Date());

  // 1) Charger tous les frais liés à la note
  const fraisCol = collection(db, "frais");
  const qFrais = query(fraisCol, where("noteDeFraisId", "==", noteId));
  const fraisSnap = await getDocs(qFrais);

  if (fraisSnap.empty) {
    // Important : si c'est vide, rien ne sera mis à jour
    throw new Error(
      `Aucun frais trouvé pour cette note (noteDeFraisId == ${noteId}). Vérifie que le champ s'appelle bien "noteDeFraisId" dans la collection "frais".`
    );
  }

  // 2) MAJ note => PAYEE
  const noteRef = doc(db, "notesDeFrais", noteId);
  await updateDoc(noteRef, {
    statut: "PAYEE",
    datePaiement: nowTs,
    dateMaj: nowTs,
  });

  // 3) MAJ frais + sources
  for (const fDoc of fraisSnap.docs) {
    const fData: any = fDoc.data();

    const sourceType = String(fData?.sourceType ?? "");
    const sourceId = String(fData?.sourceId ?? "");

    // 3a) frais => PAYE
    await updateDoc(doc(db, "frais", fDoc.id), {
      statut: "PAYE",
      dateMaj: nowTs,
    });

    // 3b) source => PAYE
    // mapping selon tes règles :
    // - DEPLACEMENT => deplacements
    // - FRAIS_BOUCHE => fraisBouche
    // - AUTRE_FRAIS => autresFrais
    if (!sourceType || !sourceId) continue;

    if (sourceType === "DEPLACEMENT") {
      await updateDoc(doc(db, "deplacements", sourceId), {
        statut: "PAYE",
        dateMaj: nowTs,
      });
    } else if (sourceType === "FRAIS_BOUCHE") {
      await updateDoc(doc(db, "fraisBouche", sourceId), {
        statut: "PAYE",
        dateMaj: nowTs,
      });
    } else if (sourceType === "AUTRE_FRAIS") {
      await updateDoc(doc(db, "autresFrais", sourceId), {
        statut: "PAYE",
        dateMaj: nowTs,
      });
    }
  }

  // ✅ Si tu as déjà ailleurs la génération/upload du reçu PDF + recuPdfUrl,
  // laisse ce code tel quel (ce fichier ne touche pas à ça ici).
}
