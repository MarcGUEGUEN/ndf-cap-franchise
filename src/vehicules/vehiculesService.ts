// src/vehicules/vehiculesService.ts
import {
addDoc,
collection,
deleteDoc,
doc,
getDocs,
serverTimestamp,
updateDoc,
writeBatch,
Timestamp,
} from "firebase/firestore";
import { db } from "../firebase/firebaseConfig";

export type MotorisationType =
| "ELECTRIQUE"
| "HYBRIDE"
| "THERMIQUE"
| "HYDROGENE";

export type PuissanceType =
| "3CV_ET_MOINS"
| "4CV"
| "5CV"
| "6CV"
| "7CV_ET_PLUS";

export type VehiculeStatut = "DEFAULT" | null;

// ✅ Nouveau champ : propriétaire du véhicule
export type VehiculeProprietaire = "ENTREPRISE" | "PERSONNEL";

export interface Vehicule {
id: string;
nom: string;
plaque: string;
motorisation: MotorisationType;
puissance: PuissanceType;
statut: VehiculeStatut;

// ✅ Nouveau champ
proprietaire: VehiculeProprietaire;

dateCreation: Date | null;
dateMaj: Date | null;
}

const COLLECTION_NAME = "vehicules";

function tsToDate(v: any): Date | null {
if (!v) return null;
if (v instanceof Date) return v;
if (typeof v?.toDate === "function") return v.toDate() as Date;
return null;
}

function normalizeProprietaire(v: any): VehiculeProprietaire {
const s = String(v ?? "PERSONNEL").toUpperCase();
return s === "ENTREPRISE" ? "ENTREPRISE" : "PERSONNEL";
}

function mapVehicule(docSnap: any): Vehicule {
const data = docSnap.data() || {};

// ✅ Nouveau schéma
const dateCreationTs = data.dateCreation as Timestamp | undefined;
const dateMajTs = data.dateMaj as Timestamp | undefined;

// ⚠️ Fallback temporaire si migration pas finie
const legacyCreatedAt = data.createdAt as Timestamp | undefined;
const legacyUpdatedAt = data.updatedAt as Timestamp | undefined;

return {
id: docSnap.id,
nom: data.nom ?? "",
plaque: data.plaque ?? "",
motorisation: (data.motorisation as MotorisationType) ?? "THERMIQUE",
puissance: (data.puissance as PuissanceType) ?? "5CV",
statut: (data.statut as VehiculeStatut) ?? null,

// ✅ Nouveau champ (par défaut PERSONNEL pour les anciens docs)
proprietaire: normalizeProprietaire(data.proprietaire),

dateCreation: tsToDate(dateCreationTs ?? legacyCreatedAt),
dateMaj: tsToDate(dateMajTs ?? legacyUpdatedAt),
};
}

/**
* Récupère tous les véhicules
* - Véhicule par défaut en premier
* - Puis les autres
* - À statut égal : date de création décroissante
*/
export async function fetchVehicules(): Promise<Vehicule[]> {
const snapshot = await getDocs(collection(db, COLLECTION_NAME));
const list = snapshot.docs.map(mapVehicule);

return list.sort((a, b) => {
const aDefault = a.statut === "DEFAULT" ? 0 : 1;
const bDefault = b.statut === "DEFAULT" ? 0 : 1;
if (aDefault !== bDefault) return aDefault - bDefault;

const ta = a.dateCreation ? a.dateCreation.getTime() : 0;
const tb = b.dateCreation ? b.dateCreation.getTime() : 0;
return tb - ta;
});
}

export interface CreateVehiculeInput {
nom: string;
plaque: string;
motorisation: MotorisationType;
puissance: PuissanceType;
isDefault: boolean;

// ✅ Nouveau champ
proprietaire: VehiculeProprietaire;
}

/**
* Crée un véhicule.
* Retourne l'id du document créé.
*/
export async function createVehicule(
input: CreateVehiculeInput
): Promise<string> {
const colRef = collection(db, COLLECTION_NAME);

const docRef = await addDoc(colRef, {
nom: input.nom,
plaque: input.plaque,
motorisation: input.motorisation,
puissance: input.puissance,
statut: input.isDefault ? "DEFAULT" : null,

// ✅ Nouveau champ
proprietaire: input.proprietaire ?? "PERSONNEL",

// ✅ Nouveau schéma
dateCreation: serverTimestamp(),
dateMaj: serverTimestamp(),
});

return docRef.id;
}

export interface UpdateVehiculeInput {
nom?: string;
plaque?: string;
motorisation?: MotorisationType;
puissance?: PuissanceType;
statut?: VehiculeStatut;

// ✅ Nouveau champ
proprietaire?: VehiculeProprietaire;
}

/**
* Met à jour un véhicule (sans gérer l’unicité du statut "par défaut")
*/
export async function updateVehicule(
id: string,
input: UpdateVehiculeInput
): Promise<void> {
const docRef = doc(db, COLLECTION_NAME, id);
await updateDoc(docRef, {
...input,
// ✅ Nouveau schéma
dateMaj: serverTimestamp(),
});
}

/**
* Supprime un véhicule
*/
export async function deleteVehiculeById(id: string): Promise<void> {
await deleteDoc(doc(db, COLLECTION_NAME, id));
}

/**
* Met un véhicule en "par défaut"
* et bascule tous les autres en statut null.
*/
export async function setVehiculeParDefaut(id: string): Promise<void> {
const colRef = collection(db, COLLECTION_NAME);
const snapshot = await getDocs(colRef);
const batch = writeBatch(db);

snapshot.docs.forEach((docSnap) => {
const vehId = docSnap.id;
batch.update(docSnap.ref, {
statut: vehId === id ? "DEFAULT" : null,
// ✅ Nouveau schéma
dateMaj: serverTimestamp(),
});
});

await batch.commit();
}
