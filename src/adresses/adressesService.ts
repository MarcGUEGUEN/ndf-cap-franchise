// src/adresses/adressesService.ts
import {
collection,
getDocs,
addDoc,
updateDoc,
deleteDoc,
doc,
serverTimestamp,
Timestamp,
QueryDocumentSnapshot,
} from "firebase/firestore";
import { db } from "../firebase/firebaseConfig";

const COLLECTION_NAME = "adresses";

export interface Adresse {
id: string;
libelle: string;
nomCourt: string; // NOUVEAU
missionId: string | null;
lat: number;
lon: number;
dateCreation: Date | null;
dateMaj: Date | null;
}

// --------- Helpers ---------
function mapAdresseDoc(snapshot: QueryDocumentSnapshot): Adresse {
const data = snapshot.data() as any;

const dateCreation =
data.dateCreation instanceof Timestamp
? data.dateCreation.toDate()
: null;

const dateMaj =
data.dateMaj instanceof Timestamp ? data.dateMaj.toDate() : null;

return {
id: snapshot.id,
libelle: data.libelle ?? "",
nomCourt: data.nomCourt ?? "", // défaut vide pour anciennes données
missionId: data.missionId ?? null,
lat: typeof data.lat === "number" ? data.lat : 0,
lon: typeof data.lon === "number" ? data.lon : 0,
dateCreation,
dateMaj,
};
}

// --------- READ ---------
export async function fetchAdresses(): Promise<Adresse[]> {
const ref = collection(db, COLLECTION_NAME);
const snap = await getDocs(ref);

const adresses = snap.docs.map(mapAdresseDoc);

// Le tri "métier" est maintenant géré dans l'écran (AdressesScreen)
return adresses;
}

// --------- CREATE ---------
export interface CreateAdresseInput {
libelle: string;
nomCourt: string; // NOUVEAU
missionId: string | null;
lat: number;
lon: number;
}

export async function createAdresse(input: CreateAdresseInput): Promise<string> {
const ref = collection(db, COLLECTION_NAME);
const docRef = await addDoc(ref, {
libelle: input.libelle,
nomCourt: input.nomCourt,
missionId: input.missionId ?? null,
lat: input.lat,
lon: input.lon,
dateCreation: serverTimestamp(),
dateMaj: serverTimestamp(),
});

return docRef.id;
}

// --------- UPDATE ---------
export interface UpdateAdresseInput {
libelle?: string;
nomCourt?: string; // NOUVEAU
missionId?: string | null;
lat?: number;
lon?: number;
}

export async function updateAdresse(id: string, data: UpdateAdresseInput) {
const ref = doc(db, COLLECTION_NAME, id);
await updateDoc(ref, {
...data,
dateMaj: serverTimestamp(),
});
}

// --------- DELETE ---------
export async function deleteAdresse(id: string) {
const ref = doc(db, COLLECTION_NAME, id);
await deleteDoc(ref);
}
