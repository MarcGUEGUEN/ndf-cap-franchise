/// src/firebase/firebaseConfig.ts
import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

// Auth
import {
  initializeAuth,
  getAuth,
  inMemoryPersistence,
} from "firebase/auth";

// RN persistence (peut planter si module natif pas dispo)
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getReactNativePersistence } from "firebase/auth";

// ⚠️ config 
const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

export const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

// Firestore + Storage
export const db = getFirestore(app);
export const storage = getStorage(app);

/**
 * ✅ Auth "robuste"
 * - essaie persistance AsyncStorage (si dispo)
 * - sinon fallback inMemoryPersistence (ne crash pas)
 * - si auth déjà initialisé, fallback getAuth(app)
 */
let _auth;
try {
  _auth = initializeAuth(app, {
    persistence: getReactNativePersistence(AsyncStorage),
  });
} catch (e) {
  try {
    _auth = initializeAuth(app, { persistence: inMemoryPersistence });
  } catch (e2) {
    _auth = getAuth(app);
  }
}

export const auth = _auth;