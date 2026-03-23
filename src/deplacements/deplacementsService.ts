// src/deplacements/deplacementsService.ts
import {
collection,
addDoc,
getDocs,
updateDoc,
deleteDoc,
doc,
Timestamp,
query,
orderBy,
where,
writeBatch,
getDoc,
} from "firebase/firestore";
import { db } from "../firebase/firebaseConfig";
import {
fetchBaremeKmForYearOrLatest,
computeKmAmount,
} from "./kmBaremeService";

import {
GRAPHHOPPER_API_KEY,
GRAPHHOPPER_ROUTE_URL,
} from "../config/graphhopperConfig";

/* =======================
TYPES
======================= */

export type DeplacementStatus =
| "ENREGISTRE"
| "SOUMIS"
| "APPROUVE"
| "PAYE"
| "REGISTRE";

export type Deplacement = {
id: string;
date: Date;
missionId: string;
missionLibelle: string;
vehiculeId: string | null;
vehiculeNom: string | null;
trajetNoms: string[];
km: number;
montant: number;
coutKm?: number;
cumulKmAvant?: number;
cumulKmApres?: number;
baremeAnnee?: number;
statut: DeplacementStatus;
carteImageUrl: string | null;
dateCreation: Date;
dateMaj: Date;
};

export type AdresseForTrajet = {
id: string;
nomCourt: string;
latitude: number;
longitude: number;
missionId: string | null;
};

export type CreateDeplacementInput = {
date: Date;
missionId: string;
missionLibelle: string;
vehiculeId: string | null;
vehiculeNom: string | null;
puissanceAdmin: string;
motorisation: string;
trajets: AdresseForTrajet[];
kmManuel?: number;
};

type VehiculeDoc = {
puissanceAdmin?: string;
puissance?: string;
motorisation?: string;
proprietaire?: "ENTREPRISE" | "PERSONNEL" | string;
};

/* =======================
HELPERS DATES
======================= */

function startOfYear(year: number) {
return new Date(year, 0, 1, 0, 0, 0, 0);
}
function endOfYear(year: number) {
return new Date(year, 11, 31, 23, 59, 59, 999);
}

function toDate_(v: any): Date | null {
const d =
v?.toDate?.() instanceof Date ? v.toDate() : v instanceof Date ? v : null;
return d ?? null;
}

function toNum_(v: any): number {
const n = typeof v === "number" ? v : Number(v);
return Number.isFinite(n) ? n : 0;
}

function normalizeStatut_(v: any): DeplacementStatus {
const s = String(v ?? "ENREGISTRE").toUpperCase();
if (s === "SOUMIS") return "SOUMIS";
if (s === "APPROUVE") return "APPROUVE";
if (s === "PAYE") return "PAYE";
if (s === "REGISTRE") return "REGISTRE";
return "ENREGISTRE";
}

async function isVehiculeEntreprise_(vehiculeId: string | null): Promise<boolean> {
if (!vehiculeId) return false;
const vehSnap = await getDoc(doc(db, "vehicules", vehiculeId));
if (!vehSnap.exists()) return false;
const veh = vehSnap.data() as VehiculeDoc;
return String(veh.proprietaire ?? "").toUpperCase() === "ENTREPRISE";
}

/* =======================
GRAPHHOPPER
======================= */

export async function computeRouteDistanceKm(
points: { latitude: number; longitude: number }[]
): Promise<number> {
if (points.length < 2) return 0;

if (!GRAPHHOPPER_API_KEY) {
throw new Error(
"Clé GraphHopper manquante. Renseigne GRAPHHOPPER_API_KEY."
);
}

const body = {
profile: "car",
points: points.map((p) => [p.longitude, p.latitude]),
elevation: false,
locale: "fr",
instructions: false,
calc_points: false,
};

const response = await fetch(
GRAPHHOPPER_ROUTE_URL + `?key=${GRAPHHOPPER_API_KEY}`,
{
method: "POST",
headers: { "Content-Type": "application/json" },
body: JSON.stringify(body),
}
);

if (!response.ok) {
const text = await response.text();
console.error("GraphHopper error:", text);
throw new Error("Erreur calcul trajet");
}

const json = await response.json();

if (
!json.paths ||
!json.paths[0] ||
typeof json.paths[0].distance !== "number"
) {
console.error("GraphHopper response unexpected:", json);
throw new Error("Réponse GraphHopper inattendue");
}

const distanceMeters = json.paths[0].distance as number;
const distanceKm = distanceMeters / 1000;

return Math.round(distanceKm * 10) / 10;
}

/* =======================
CRUD
======================= */

const COLLECTION = "deplacements";

function fromFirestore(docSnap: any): Deplacement {
const data = docSnap.data();
const id = docSnap.id;

return {
id,
date: data.date?.toDate?.() ?? new Date(),
missionId: data.missionId ?? "",
missionLibelle: data.missionLibelle ?? "",
vehiculeId: data.vehiculeId ?? null,
vehiculeNom: data.vehiculeNom ?? null,
trajetNoms: Array.isArray(data.trajetNoms) ? data.trajetNoms : [],
km: toNum_(data.km ?? 0),
montant: toNum_(data.montant ?? 0),
coutKm: toNum_(data.coutKm ?? 0),
cumulKmAvant: toNum_(data.cumulKmAvant ?? 0),
cumulKmApres: toNum_(data.cumulKmApres ?? 0),
baremeAnnee: toNum_(data.baremeAnnee ?? 0),
statut: normalizeStatut_(data.statut),
carteImageUrl: data.carteImageUrl ?? null,
dateCreation: data.dateCreation?.toDate?.() ?? new Date(),
dateMaj: data.dateMaj?.toDate?.() ?? new Date(),
};
}

export async function fetchDeplacements(): Promise<Deplacement[]> {
const ref = collection(db, COLLECTION);
const q = query(ref, orderBy("date", "desc"));
const snap = await getDocs(q);

const list: Deplacement[] = [];
snap.forEach((docSnap) => list.push(fromFirestore(docSnap)));

return [...list].sort((a, b) => {
if (a.statut !== b.statut) {
return a.statut === "ENREGISTRE" ? -1 : 1;
}
return b.date.getTime() - a.date.getTime();
});
}

export async function createDeplacement(
input: CreateDeplacementInput
): Promise<void> {
if (input.trajets.length < 2) {
throw new Error("Le trajet doit comporter au moins deux points.");
}

// 1) Détermination du kilométrage
let km: number;

if (input.kmManuel && input.kmManuel > 0) {
km = input.kmManuel;
} else {
const points = input.trajets.map((a) => ({
latitude: a.latitude,
longitude: a.longitude,
}));
km = await computeRouteDistanceKm(points);
}

const trajetNoms = input.trajets.map((t) => t.nomCourt);

const now = new Date();
const ref = collection(db, COLLECTION);

const isEntreprise = await isVehiculeEntreprise_(input.vehiculeId);

// ✅ CAS ENTREPRISE : on enregistre un REGISTRE (km + trajetsNoms + mission choisie)
// et on n'alimente PAS bareme/cumul/montant/coutKm.
if (isEntreprise) {
await addDoc(ref, {
date: Timestamp.fromDate(input.date),

// ✅ mission choisie
missionId: input.missionId,
missionLibelle: input.missionLibelle,

// ✅ AJOUTER CES 2 LIGNES
vehiculeId: input.vehiculeId,
vehiculeNom: input.vehiculeNom,

trajetNoms,
km,

statut: "REGISTRE",

dateCreation: Timestamp.fromDate(now),
dateMaj: Timestamp.fromDate(now),
});

return;
}

// ✅ CAS NORMAL (inchangé)
await addDoc(ref, {
date: Timestamp.fromDate(input.date),
missionId: input.missionId,
missionLibelle: input.missionLibelle,
vehiculeId: input.vehiculeId,
vehiculeNom: input.vehiculeNom,
trajetNoms,
km,
montant: 0,
coutKm: 0,
cumulKmAvant: 0,
cumulKmApres: 0,
baremeAnnee: input.date.getFullYear(),
statut: "ENREGISTRE",
carteImageUrl: null,
dateCreation: Timestamp.fromDate(now),
dateMaj: Timestamp.fromDate(now),
});

// ✅ Recalcul immédiatement après création (si véhicule connu)
if (input.vehiculeId) {
await recomputeCumulKmForVehiculeYear({
vehiculeId: input.vehiculeId,
year: input.date.getFullYear(),
});
}
}

export async function updateDeplacementStatut(
id: string,
statut: DeplacementStatus
): Promise<void> {
const ref = doc(db, COLLECTION, id);

await updateDoc(ref, {
statut,
dateMaj: Timestamp.fromDate(new Date()),
});
}

export async function deleteDeplacement(id: string): Promise<void> {
// ✅ On lit avant suppression pour récupérer vehiculeId + date (année)
const snap = await getDoc(doc(db, COLLECTION, id));
const data = snap.exists() ? (snap.data() as any) : null;

const vehiculeId: string | null = data?.vehiculeId ?? null;
const dt: Date | null = toDate_(data?.date);
const year = (dt ?? new Date()).getFullYear();
const statut = normalizeStatut_(data?.statut);

await deleteDoc(doc(db, COLLECTION, id));

// Si c'est un déplacement "REGISTRE" (entreprise), il n'impacte pas le cumul.
// (Et de toute façon vehiculeId est généralement null dans ce cas)
const isEntreprise = await isVehiculeEntreprise_(vehiculeId);
if (isEntreprise && statut === "REGISTRE") return;

// ✅ Recalcul immédiatement après suppression
if (vehiculeId) {
await recomputeCumulKmForVehiculeYear({ vehiculeId, year });
}
}

/* =======================
🔁 RECALCUL CUMUL KM

RÈGLE :
- Le cumul est calculé en tenant compte de TOUS les déplacements de l'année
(peu importe le statut), dans l'ordre (date ASC, dateCreation ASC)
- MAIS on ne met à jour (write) QUE les déplacements avec statut ENREGISTRE
- Barème : si celui de l'année n'existe pas -> on prend le plus récent.
- Les déplacements "REGISTRE" (entreprise) sont exclus (pas de cumul).
======================= */

export async function recomputeCumulKmForVehiculeYear(params: {
vehiculeId: string;
year: number;
}) {
const { vehiculeId, year } = params;
if (!vehiculeId) return;

// 1) Récup véhicule => puissance/motorisation
const vehSnap = await getDoc(doc(db, "vehicules", vehiculeId));
if (!vehSnap.exists()) return;

const veh = vehSnap.data() as VehiculeDoc;
const puissanceKey = (veh.puissanceAdmin ?? veh.puissance ?? "").toString();
const motorisation = (veh.motorisation ?? "").toString();

// 2) Barème année (ou dernier disponible)
const bareme = await fetchBaremeKmForYearOrLatest(year);

// 3) Charge tous les déplacements du véhicule (tri date asc)
const qDeps = query(
collection(db, "deplacements"),
where("vehiculeId", "==", vehiculeId),
orderBy("date", "asc")
);

const snap = await getDocs(qDeps);

const from = startOfYear(year);
const to = endOfYear(year);

// 🔥 PAS DE FILTRE STATUT ICI (on garde tout pour le cumul)
// ✅ MAIS on exclut REGISTRE (entreprise)
const depsAllYear = snap.docs
.map((d) => ({ id: d.id, ...(d.data() as any) }))
.filter((d) => {
const statut = normalizeStatut_(d.statut);
if (statut === "REGISTRE") return false;

const dt = toDate_(d.date);
if (!dt) return false;
return dt >= from && dt <= to;
})
.sort((a, b) => {
const da = toDate_(a.date)?.getTime?.() ?? 0;
const dbb = toDate_(b.date)?.getTime?.() ?? 0;
if (da !== dbb) return da - dbb;

const ca = toDate_(a.dateCreation)?.getTime?.() ?? 0;
const cb = toDate_(b.dateCreation)?.getTime?.() ?? 0;
return ca - cb;
});

// 4) Recalcul cumul + (re)montant UNIQUEMENT pour ENREGISTRE
let cumul = 0;
const nowTs = Timestamp.fromDate(new Date());
const CHUNK = 450;

for (let i = 0; i < depsAllYear.length; i += CHUNK) {
const part = depsAllYear.slice(i, i + CHUNK);
const batch = writeBatch(db);

let hasWrites = false;

for (const d of part) {
const statut = normalizeStatut_(d.statut);
const kmSafe = toNum_(d.km);

const cumulAvant = cumul;

const res = computeKmAmount({
km: kmSafe,
cumulKmAvant: cumulAvant,
puissanceKey,
motorisation,
bareme,
});

cumul = res.cumulKmApres;

// ✅ update seulement ENREGISTRE, mais avec l'année réellement utilisée
if (statut === "ENREGISTRE") {
batch.update(doc(db, "deplacements", d.id), {
cumulKmAvant: res.cumulKmAvant,
cumulKmApres: res.cumulKmApres,
montant: res.montant,
coutKm: res.coutKm,
baremeAnnee: bareme.annee,
dateMaj: nowTs,
});
hasWrites = true;
}
}

if (hasWrites) await batch.commit();
}
}