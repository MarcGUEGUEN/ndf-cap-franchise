// src/deplacements/kmBaremeService.ts
import {
  doc,
  getDoc,
  collection,
  getDocs,
  query,
  orderBy,
  limit,
} from "firebase/firestore";
import { db } from "../firebase/firebaseConfig";

export type KmTranche = {
  // Modèle "app" (prévu)
  maxKm?: number; // ex 5000, 20000 (pas pour t3)
  coef?: number; // ex 0.606
  forfait?: number; // ex 1330 (pour t2)

  // Modèle "Firestore actuel" (compat)
  plafondKm?: number; // ex 5000, 20000
  taux?: number; // ex 0.606
};

export type BaremePuissance = {
  t1: KmTranche;
  t2: KmTranche;
  t3: KmTranche;
};

export type BaremeKm = {
  annee: number;

  /**
   * Majorateur électrique MULTIPLICATIF.
   * Exemple: 1.2 (= +20%)
   */
  electriqueMajorateur: number;

  tranches: Record<string, BaremePuissance>; // ex "4CV" => {t1,t2,t3}
};

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

function toNum_(v: any): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  if (typeof v === "string") {
    const s = v.trim().replace(/\s/g, "").replace(",", ".");
    const n = Number(s);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

/**
 * Normalise les clés de puissance pour matcher les clés Firestore:
 * - "4" -> "4CV"
 * - "4 cv" -> "4CV"
 * - "7CV et plus" -> "7CV"
 * - "3CV et moins" -> "3CV"
 */
function normalizePuissanceKey_(raw: string): string {
  const s = String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, " "); // espaces propres

  if (!s) return "";

  // cas "4" / "5" / "6" / "7"
  if (/^[0-9]+$/.test(s)) return `${s}CV`;

  // enlève " ET PLUS" / " ET MOINS"
  let out = s.replace(/\s+ET\s+PLUS$/i, "").replace(/\s+ET\s+MOINS$/i, "");

  // enlève espaces
  out = out.replace(/\s+/g, "");

  return out;
}

/**
 * Helpers compat tranche:
 * - coef || taux
 * - maxKm || plafondKm
 */
function trancheCoef_(t: KmTranche): number {
  return toNum_((t as any).coef ?? (t as any).taux);
}
function trancheMaxKm_(t: KmTranche, fallback: number): number {
  const v = (t as any).maxKm ?? (t as any).plafondKm ?? fallback;
  return toNum_(v);
}

/**
 * Convertit le doc Firestore -> BaremeKm (avec compat champs)
 */
function parseBaremeDoc_(anneeFallback: number, data: any): BaremeKm {
  if (!data?.tranches) {
    throw new Error(`Barème ${anneeFallback} invalide (tranches manquantes).`);
  }

  // Compat majorateur:
  // - data.electriqueMajorateur: 1.2
  // - data.majorationElectrique: 0.2  (=> majorateur = 1 + 0.2)
  const majoration = toNum_(data.majorationElectrique ?? 0);
  const electriqueMajorateur =
    data.electriqueMajorateur != null
      ? toNum_(data.electriqueMajorateur)
      : 1 + majoration;

  return {
    annee: Number(data.annee ?? anneeFallback),
    electriqueMajorateur: electriqueMajorateur || 1,
    tranches: data.tranches,
  };
}

/**
 * Lit le barème dans Firestore (document: baremesKilometriques/{annee})
 * Lève une erreur si introuvable.
 */
export async function fetchBaremeKmForYear(annee: number): Promise<BaremeKm> {
  const ref = doc(db, "baremesKilometriques", String(annee));
  const snap = await getDoc(ref);

  if (!snap.exists()) {
    throw new Error(`Barème kilométrique introuvable pour ${annee}.`);
  }

  return parseBaremeDoc_(annee, snap.data());
}

/**
 * ✅ NOUVEAU : retourne le barème demandé si présent,
 * sinon le barème de l'année la plus récente disponible.
 */
export async function fetchBaremeKmForYearOrLatest(annee: number): Promise<BaremeKm> {
  // 1) tente l'année demandée
  const ref = doc(db, "baremesKilometriques", String(annee));
  const snap = await getDoc(ref);
  if (snap.exists()) {
    return parseBaremeDoc_(annee, snap.data());
  }

  // 2) fallback : doc le plus récent (id "YYYY" => tri lexicographique ok)
  const colRef = collection(db, "baremesKilometriques");
  const q = query(colRef, orderBy("__name__", "desc"), limit(1));
  const s2 = await getDocs(q);

  if (s2.empty) {
    throw new Error(
      `Aucun barème kilométrique trouvé dans Firestore (collection baremesKilometriques vide).`
    );
  }

  const latest = s2.docs[0];
  const latestId = latest.id; // ex "2025"
  const latestYear = Number(latestId) || annee;

  return parseBaremeDoc_(latestYear, latest.data());
}

/**
 * Calcule le montant d’UN déplacement en ventilant ses km sur les tranches,
 * en fonction du cumul annuel avant ce déplacement.
 */
export function computeKmAmount(params: {
  km: number;
  cumulKmAvant: number;
  puissanceKey: string; // ex "4CV" (mais tolère "4", "4 cv", etc.)
  motorisation?: string; // ex "ELECTRIQUE" / "ESSENCE" / ...
  bareme: BaremeKm;
}) {
  const { km, cumulKmAvant, puissanceKey, motorisation, bareme } = params;

  const key = normalizePuissanceKey_(puissanceKey);

  const p = bareme.tranches?.[key];
  if (!p) {
    const keys = Object.keys(bareme.tranches || {});
    throw new Error(
      `Barème: puissance inconnue "${puissanceKey}" (normalisée "${key}") pour ${bareme.annee}. ` +
        `Clés disponibles: ${keys.join(", ")}`
    );
  }

  const start = Math.max(0, toNum_(cumulKmAvant));
  const kmSafe = Math.max(0, toNum_(km));
  const end = start + kmSafe;

  // bornes (compat maxKm/plafondKm)
  const b1 = trancheMaxKm_(p.t1, 5000);
  const b2 = trancheMaxKm_(p.t2, 20000);

  // km dans chaque tranche
  const kmT1 = Math.max(0, Math.min(end, b1) - Math.min(start, b1));
  const kmT2 = Math.max(0, Math.min(end, b2) - Math.max(start, b1));
  const kmT3 = Math.max(0, end - Math.max(start, b2));

  // coût par tranche (compat coef/taux)
  const costT1 = kmT1 * trancheCoef_(p.t1);

  // Tranche 2 : coef * km + forfait (au prorata)
  const spanT2 = Math.max(1, b2 - b1);
  const forfaitT2 = toNum_((p.t2 as any).forfait ?? 0);
  const prorataForfaitT2 = forfaitT2 * (kmT2 / spanT2);
  const costT2 = kmT2 * trancheCoef_(p.t2) + prorataForfaitT2;

  const costT3 = kmT3 * trancheCoef_(p.t3);

  let montant = costT1 + costT2 + costT3;

  const isElec =
    typeof motorisation === "string" &&
    motorisation.toUpperCase().includes("ELECT"); // tolère "ELECTRIQUE"

  if (isElec) montant *= toNum_(bareme.electriqueMajorateur || 1);

  montant = round2(montant);

  const cumulKmApres = round2(end);
  const coutKm = kmSafe > 0 ? round2(montant / kmSafe) : 0;

  return {
    montant,
    coutKm,
    cumulKmAvant: round2(start),
    cumulKmApres,
    breakdown: {
      kmT1,
      kmT2,
      kmT3,
      costT1: round2(costT1),
      costT2: round2(costT2),
      costT3: round2(costT3),
      electrique: isElec,
      puissanceKeyUsed: key,
      used: {
        b1,
        b2,
        coefT1: trancheCoef_(p.t1),
        coefT2: trancheCoef_(p.t2),
        coefT3: trancheCoef_(p.t3),
        forfaitT2,
        majorateurElec: toNum_(bareme.electriqueMajorateur || 1),
      },
    },
  };
}
