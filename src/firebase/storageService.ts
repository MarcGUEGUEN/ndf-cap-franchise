import { storage } from "./firebaseConfig";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";

// petit helper pour avoir une extension
function guessExt(uri: string): string {
  const clean = uri.split("?")[0];
  const dot = clean.lastIndexOf(".");
  if (dot === -1) return "jpg";
  return clean.substring(dot + 1).toLowerCase();
}

function guessContentType(ext: string): string {
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "pdf") return "application/pdf";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  return "application/octet-stream";
}

/**
 * Upload n'importe quel fichier accessible via uri (ImagePicker ou DocumentPicker)
 * Retourne downloadURL
 */
export async function uploadUriToStorage(opts: {
  uri: string;
  folder: string; // ex: "ndf/virements"
  filenameBase?: string; // ex: "2025-01"
}): Promise<string> {
  const { uri, folder, filenameBase } = opts;

  const ext = guessExt(uri);
  const contentType = guessContentType(ext);

  // ⚠️ Expo: on transforme en Blob via fetch(uri)
  const res = await fetch(uri);
  const blob = await res.blob();

  const ts = Date.now();
  const safeBase = (filenameBase ?? "file").replace(/[^a-zA-Z0-9-_]/g, "_");
  const path = `${folder}/${safeBase}_${ts}.${ext}`;

  const storageRef = ref(storage, path);
  await uploadBytes(storageRef, blob, { contentType });

  return await getDownloadURL(storageRef);
}
