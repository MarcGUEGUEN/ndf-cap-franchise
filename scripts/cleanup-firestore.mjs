// scripts/cleanup-firestore.mjs
import { initializeApp, getApps } from "firebase/app";
import { getFirestore, collection, getDocs, writeBatch, doc } from "firebase/firestore";

// 🔁 Mets ici exactement la même config que dans src/firebase/firebaseConfig.ts
const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
const db = getFirestore(app);

function isLocalFileUri(v) {
  return typeof v === "string" && v.startsWith("file://");
}

async function run() {
  console.log("Lecture notesDeFrais...");
  const snap = await getDocs(collection(db, "notesDeFrais"));

  let cleaned = 0;
  let touched = 0;

  const batch = writeBatch(db);

  snap.forEach((d) => {
    const data = d.data() || {};
    const updates = {};

    // ✅ champs potentiels à nettoyer
    const candidates = ["recuPdfUri", "excelUri", "excelCsvUri"];

    for (const key of candidates) {
      if (isLocalFileUri(data[key])) {
        updates[key] = null; // on met null (ou tu peux supprimer le champ si tu veux)
        cleaned++;
      }
    }

    if (Object.keys(updates).length > 0) {
      batch.update(doc(db, "notesDeFrais", d.id), updates);
      touched++;
    }
  });

  if (touched === 0) {
    console.log("✅ Rien à nettoyer.");
    return;
  }

  console.log(`Docs à modifier: ${touched}, champs nettoyés: ${cleaned}`);
  await batch.commit();
  console.log("✅ Nettoyage terminé.");
}

run().catch((e) => {
  console.error("❌ Erreur:", e);
  process.exit(1);
});
