// src/ndfApprouver/ndfApprouverService.ts
import { db } from "../firebase/firebaseConfig";
import {
  collection,
  doc,
  getDocs,
  query,
  Timestamp,
  where,
  writeBatch,
} from "firebase/firestore";

export type NoteStatut = "SOUMISE" | "APPROUVEE";
export type FraisStatut = "SOUMIS" | "APPROUVE";
export type SourceType = "DEPLACEMENT" | "FRAIS_BOUCHE" | "AUTRE_FRAIS";

export type NoteDeFrais = {
  id: string;
  numero: string;
  montantHt: number;
  montantTva: number;
  montantTtc: number;
  statut: NoteStatut;
  dateSoumission: string;
  dateSoumissionDate: Date;
};

export type Frais = {
  id: string;
  noteDeFraisId: string;

  sourceType: SourceType;
  sourceId: string;

  dateFrais: Date;
  typeLibelle: string;
  missionLibelle: string;
  motif: string;

  montantHt: number;
  montantTva: number;
  montantTtc: number;

  statut: FraisStatut;

  justificatifsUrls?: string[];
};

function toDate(v: any): Date {
  if (!v) return new Date();
  if (v instanceof Date) return v;
  if (v instanceof Timestamp) return v.toDate();
  if (typeof v?.toDate === "function") return v.toDate();
  return new Date();
}

function formatDateFR(d: Date): string {
  return d.toLocaleDateString("fr-FR");
}

export async function fetchNotesSoumises(): Promise<NoteDeFrais[]> {
  const q = query(collection(db, "notesDeFrais"), where("statut", "==", "SOUMISE"));
  const snap = await getDocs(q);

  const out: NoteDeFrais[] = [];
  snap.forEach((s) => {
    const d: any = s.data();
    const ds = toDate(d.dateSoumission ?? d.dateCreation);

    out.push({
      id: s.id,
      numero: d.numero ?? "(sans numéro)",
      montantHt: Number(d.montantHt ?? 0),
      montantTva: Number(d.montantTva ?? 0),
      montantTtc: Number(d.montantTtc ?? 0),
      statut: "SOUMISE",
      dateSoumission: formatDateFR(ds),
      dateSoumissionDate: ds,
    });
  });

  out.sort((a, b) => a.dateSoumissionDate.getTime() - b.dateSoumissionDate.getTime());
  return out;
}

export async function fetchFraisByNoteId(noteId: string): Promise<Frais[]> {
  const q = query(collection(db, "frais"), where("noteDeFraisId", "==", noteId));
  const snap = await getDocs(q);

  const out: Frais[] = [];
  snap.forEach((s) => {
    const d: any = s.data();

    out.push({
      id: s.id,
      noteDeFraisId: d.noteDeFraisId,
      sourceType: d.sourceType,
      sourceId: d.sourceId,
      dateFrais: toDate(d.dateFrais),
      typeLibelle: d.typeLibelle ?? "",
      missionLibelle: d.missionLibelle ?? "",
      motif: d.motif ?? "",
      montantHt: Number(d.montantHt ?? 0),
      montantTva: Number(d.montantTva ?? 0),
      montantTtc: Number(d.montantTtc ?? 0),
      statut: d.statut ?? "SOUMIS",
      justificatifsUrls: Array.isArray(d.justificatifsUrls)
        ? d.justificatifsUrls
        : [],
    });
  });

  out.sort((a, b) => a.dateFrais.getTime() - b.dateFrais.getTime());
  return out;
}

function getSourceRef(type: SourceType, id: string) {
  if (type === "DEPLACEMENT") return doc(db, "deplacements", id);
  if (type === "FRAIS_BOUCHE") return doc(db, "fraisBouche", id);
  return doc(db, "autresFrais", id);
}

export async function approuverNoteDeFrais(noteId: string) {
  const frais = await fetchFraisByNoteId(noteId);
  const batch = writeBatch(db);

  frais.forEach((f) => {
    batch.update(getSourceRef(f.sourceType, f.sourceId), { statut: "APPROUVE" });
    batch.update(doc(db, "frais", f.id), { statut: "APPROUVE" });
  });

  batch.update(doc(db, "notesDeFrais", noteId), { statut: "APPROUVEE" });
  await batch.commit();
}

export async function rejeterNoteDeFrais(noteId: string) {
  const frais = await fetchFraisByNoteId(noteId);
  const batch = writeBatch(db);

  frais.forEach((f) => {
    batch.update(getSourceRef(f.sourceType, f.sourceId), { statut: "ENREGISTRE" });
    batch.delete(doc(db, "frais", f.id));
  });

  batch.delete(doc(db, "notesDeFrais", noteId));
  await batch.commit();
}
