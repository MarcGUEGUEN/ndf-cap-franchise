// src/ndf/ndfService.ts
import * as FileSystem from "expo-file-system";
import { ref, uploadBytes, getDownloadURL, FirebaseStorage } from "firebase/storage";
import type { Deplacement } from "../deplacements/deplacementsService";

type FraisRow = {
  id: string;
  sourceType: "DEPLACEMENT" | "FRAIS_BOUCHE" | "AUTRE_FRAIS";
  sourceId: string;

  dateFrais: Date;
  typeLibelle: "Déplacement" | "Frais de bouche" | "Autres frais";
  missionLibelle: string;
  motif: string;

  montantHt: number;
  montantTva: number;
  montantTtc: number;

  justificatifsUrls?: string[];
  rectoImageUri?: string | null;
  versoImageUri?: string | null;
  factureImageUrls?: string[];
};

function getCacheDir(): string {
  const base = FileSystem.cacheDirectory;
  if (base == null) throw new Error("Aucun répertoire cache disponible (FileSystem.cacheDirectory null).");
  return base;
}

export function sanitizeFileName(name: string) {
  const s = String(name ?? "").replace(/[^\w\d-_ ]+/g, "").trim();
  return s.length ? s : "note-de-frais";
}

function csvEscape(v: unknown) {
  const s = String(v ?? "");
  // CSV RFC4180-ish: quote if contains quote, comma, newline, semicolon (souvent utilisé FR)
  if (/[",\n\r;]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function formatDateFR(d: Date) {
  return d.toLocaleDateString("fr-FR");
}

function formatNumberFR(n: number) {
  // on garde un point ou virgule ? => CSV souvent mieux en "standard" (.)
  // mais comme c’est destiné à Excel FR, on met une virgule et 2 décimales
  const x = Number(n || 0);
  return x.toFixed(2).replace(".", ",");
}

function getJustifsForRow(r: FraisRow): string[] {
  if (Array.isArray(r.justificatifsUrls) && r.justificatifsUrls.length) return r.justificatifsUrls.filter(Boolean);

  if (r.sourceType === "FRAIS_BOUCHE") {
    return [r.rectoImageUri, r.versoImageUri].filter(Boolean) as string[];
  }
  if (r.sourceType === "AUTRE_FRAIS") {
    return (r.factureImageUrls ?? []).filter(Boolean);
  }
  return [];
}

/**
 * Génère un CSV en cache (utf8) et renvoie le localUri.
 * Colonnes demandées :
 * 1 Date de la dépense (dateFrais)
 * 2 Objet (missionLibelle)
 * 3 Type de frais (typeLibelle)
 * 4 Précision si autre frais (motif)
 * 5 km si déplacement (deplacement.km)
 * 6 Coût du km (deplacement.coutKm / coutDuKm / …)
 * 7 Montant HT (montantHt)
 * 8 Montant TVA (montantTva)
 * 9 Montant TTC (montantTtc)
 * 10 Justificatifs (urls)
 */
export async function generateCsvLocal(params: {
  noteLibelle: string;
  rows: FraisRow[];
  deplacementsMap: Map<string, Deplacement>;
}) {
  const { noteLibelle, rows, deplacementsMap } = params;

  const header = [
    "Date de la dépense",
    "Objet",
    "Type de frais",
    "Précision si autre frais",
    "km si déplacement",
    "Coût du km",
    "Montant HT",
    "Montant TVA",
    "Montant TTC",
    "Justificatifs",
  ];

  const lines: string[] = [];
  // séparateur ; (souvent mieux pour Excel FR)
  const sep = ";";
  lines.push(header.map(csvEscape).join(sep));

  for (const r of rows) {
    const dep = r.sourceType === "DEPLACEMENT" ? (deplacementsMap.get(r.sourceId) as any) : null;

    const km = dep?.km ?? "";
    const coutKm =
      dep?.coutKm ??
      dep?.coutDuKm ??
      dep?.cout_km ??
      dep?.coutKmPrisEnCompte ??
      "";

    const justifs = getJustifsForRow(r).join(" | ");

    const row = [
      formatDateFR(r.dateFrais),
      r.missionLibelle,
      r.typeLibelle,
      r.sourceType === "AUTRE_FRAIS" ? r.motif : "",
      km,
      coutKm,
      formatNumberFR(r.montantHt),
      formatNumberFR(r.montantTva),
      formatNumberFR(r.montantTtc),
      justifs,
    ];

    lines.push(row.map(csvEscape).join(sep));
  }

  const csv = lines.join("\n");
  const base = getCacheDir();
  const safeName = sanitizeFileName(noteLibelle);
  const localUri = `${base}${safeName}.csv`;

  await FileSystem.writeAsStringAsync(localUri, csv, { encoding: "utf8" });
  return localUri;
}

/**
 * Upload d’un fichier local (file://...) vers Firebase Storage
 */
export async function uploadLocalFileToStorage(params: {
  storage: FirebaseStorage;
  localUri: string;
  storagePath: string;
  contentType: string;
}) {
  const { storage, localUri, storagePath, contentType } = params;

  const r = ref(storage, storagePath);

  // Expo/RN: fetch(file://...) => blob OK
  const resp = await fetch(localUri);
  const blob = await resp.blob();

  await uploadBytes(r, blob, { contentType });
  const url = await getDownloadURL(r);

  return { url, storagePath };
}
