// src/firebase/authService.ts
import { auth } from "./firebaseConfig";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  User,
} from "firebase/auth";

export function getCurrentUser(): User | null {
  return auth.currentUser;
}

export async function signIn(email: string, password: string) {
  const cred = await signInWithEmailAndPassword(auth, email, password);
  return cred.user;
}

export async function signOutUser() {
  await signOut(auth);
}

/**
 * Attend que Firebase Auth ait fini d'initialiser la session persistée.
 * (Sinon au démarrage auth.currentUser peut être null quelques ms)
 */
export function waitForAuthReady(): Promise<User | null> {
  return new Promise((resolve) => {
    const unsub = onAuthStateChanged(auth, (user) => {
      unsub();
      resolve(user);
    });
  });
}

