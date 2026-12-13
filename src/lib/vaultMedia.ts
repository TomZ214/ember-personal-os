/**
 * Encrypted media store for the vault — photos & videos.
 *
 * Bytes never leave this device: each file is AES-256-GCM encrypted with the
 * vault's media key (see crypto.ts) and stored in IndexedDB. Metadata lives in
 * a separate object store so the gallery can list items without loading every
 * (potentially huge) ciphertext into memory. Deliberately NOT cloud-synced.
 */

import { createDatabase } from "./idb";

export interface MediaMeta {
  id: string;
  name: string;
  type: string;
  size: number;
  addedAt: string;
  iv: string; // base64 GCM nonce for this item's ciphertext
}

const DB = "ember-vault-media";
const META = "meta";
const CIPHER = "cipher";

const transaction = createDatabase(DB, (db) => {
  if (!db.objectStoreNames.contains(META)) db.createObjectStore(META, { keyPath: "id" });
  if (!db.objectStoreNames.contains(CIPHER)) db.createObjectStore(CIPHER);
});

export async function putMedia(meta: MediaMeta, cipher: ArrayBuffer): Promise<void> {
  await transaction([META, CIPHER], "readwrite", (tx) => {
    tx.objectStore(META).put(meta);
    tx.objectStore(CIPHER).put(cipher, meta.id);
  });
}

export async function listMedia(): Promise<MediaMeta[]> {
  const rows = await transaction<MediaMeta[]>(META, "readonly", (tx) => tx.objectStore(META).getAll());
  return (rows ?? []).sort((a, b) => b.addedAt.localeCompare(a.addedAt));
}

export async function getCipher(id: string): Promise<ArrayBuffer | null> {
  const cipher = await transaction<ArrayBuffer>(CIPHER, "readonly", (tx) => tx.objectStore(CIPHER).get(id));
  return cipher ?? null;
}

export async function deleteMedia(id: string): Promise<void> {
  await transaction([META, CIPHER], "readwrite", (tx) => {
    tx.objectStore(META).delete(id);
    tx.objectStore(CIPHER).delete(id);
  });
}
