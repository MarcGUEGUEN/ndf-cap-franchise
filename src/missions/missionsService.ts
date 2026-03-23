// src/missions/missionsService.ts
import {
  collection,
  getDocs,
  addDoc,
  serverTimestamp,
  query,
  orderBy,
  doc,
  updateDoc,
  deleteDoc,
  where,
} from "firebase/firestore";
import { db } from "../firebase/firebaseConfig";

export type MissionStatus = "EN_COURS" | "CLOTUREE";

export type Mission = {
  id: string;
  libelle: string;
  statut: MissionStatus;
  dateCreation: Date | null;
  dateMaj: Date | null;
};

const COLLECTION = "missions";
const missionsCollection = collection(db, COLLECTION);

/* -------------------------------------------------------------------------- */
/*                                   FETCH                                    */
/* -------------------------------------------------------------------------- */

export async function fetchMissions(): Promise<Mission[]> {
  const q = query(missionsCollection, orderBy("dateCreation", "desc"));
  const snap = await getDocs(q);

  const missions: Mission[] = snap.docs.map((d) => {
    const data = d.data() as any;
    return {
      id: d.id,
      libelle: data.libelle ?? "",
      statut: (data.statut as MissionStatus) ?? "EN_COURS",
      dateCreation: data.dateCreation?.toDate?.() ?? null,
      dateMaj: data.dateMaj?.toDate?.() ?? null,
    };
  });

  return missions;
}

/* Liste uniquement les missions EN_COURS */
export async function fetchMissionsEnCours(): Promise<Mission[]> {
  const q = query(
    missionsCollection,
    where("statut", "==", "EN_COURS"),
    orderBy("dateCreation", "desc")
  );
  const snap = await getDocs(q);

  return snap.docs.map((d) => {
    const data = d.data() as any;
    return {
      id: d.id,
      libelle: data.libelle ?? "",
      statut: (data.statut as MissionStatus) ?? "EN_COURS",
      dateCreation: data.dateCreation?.toDate?.() ?? null,
      dateMaj: data.dateMaj?.toDate?.() ?? null,
    };
  });
}

/* -------------------------------------------------------------------------- */
/*                                   CREATE                                   */
/* -------------------------------------------------------------------------- */

export async function createMission(libelle: string): Promise<Mission> {
  const now = serverTimestamp();

  const ref = await addDoc(missionsCollection, {
    libelle,
    statut: "EN_COURS",
    dateCreation: now,
    dateMaj: now,
  });

  return {
    id: ref.id,
    libelle,
    statut: "EN_COURS",
    dateCreation: null,
    dateMaj: null,
  };
}

/* -------------------------------------------------------------------------- */
/*                                   UPDATE                                   */
/* -------------------------------------------------------------------------- */

export async function updateMissionLibelle(
  id: string,
  libelle: string
): Promise<void> {
  const ref = doc(db, COLLECTION, id);
  await updateDoc(ref, {
    libelle,
    dateMaj: serverTimestamp(),
  });
}

export async function updateMissionStatut(
  id: string,
  statut: MissionStatus
): Promise<void> {
  const ref = doc(db, COLLECTION, id);
  await updateDoc(ref, {
    statut,
    dateMaj: serverTimestamp(),
  });
}

/* -------------------------------------------------------------------------- */
/*                                   DELETE                                   */
/* -------------------------------------------------------------------------- */

export async function deleteMission(id: string): Promise<void> {
  const ref = doc(db, COLLECTION, id);
  await deleteDoc(ref);
}
