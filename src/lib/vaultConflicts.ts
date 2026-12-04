import { SYNC_OWNER_KEY } from "./cloud";
import { decryptVault, encryptVault, readVaultBlob, saveVaultBlob, VaultChangedError, type VaultBlob } from "@/lib/crypto";
import type { VaultEntry } from "./types";

function conflictKey(): string {
  const owner = localStorage.getItem(SYNC_OWNER_KEY);
  return `ember-vault-conflicts:${JSON.stringify(owner)}`;
}

function readConflicts(key: string): string[] {
  return JSON.parse(localStorage.getItem(key) ?? "[]") as string[];
}

export function queueVaultConflict(raw: string): void {
  const key = conflictKey();
  const pending = readConflicts(key);
  if (!pending.includes(raw)) localStorage.setItem(key, JSON.stringify([raw, ...pending]));
}

export async function mergeVaultConflicts(pass: string, entries: VaultEntry[], raw: string) {
  const key = conflictKey();
  const pending = readConflicts(key);
  const merged = new Map(entries.map((entry) => [entry.id, entry]));
  const recovered = new Set<string>();

  for (const copy of pending) {
    try {
      const plain = await decryptVault(pass, JSON.parse(copy) as VaultBlob);
      const list = JSON.parse(plain) as VaultEntry[];
      if (!Array.isArray(list) || !list.every((entry) => typeof entry?.id === "string")) continue;
      for (const entry of list) {
        if (!merged.has(entry.id)) merged.set(entry.id, entry);
      }
      recovered.add(copy);
    } catch {
      // Keep copies that could not be opened with this passphrase.
    }
  }

  if (key !== conflictKey() || readVaultBlob() !== raw) throw new VaultChangedError();
  if (!recovered.size) return { entries, raw, status: "unlocked" } as const;

  const next = [...merged.values()];
  let saved: string;
  try {
    const blob = await encryptVault(pass, JSON.stringify(next));
    if (key !== conflictKey()) throw new VaultChangedError();
    saved = saveVaultBlob(blob, raw);
  } catch (error) {
    if (error instanceof VaultChangedError) throw error;
    return { entries, raw, status: "saveFailed" } as const;
  }

  // Sync may have queued another copy while encryption was in progress.
  const remaining = readConflicts(key).filter((copy) => !recovered.has(copy));
  if (remaining.length) localStorage.setItem(key, JSON.stringify(remaining));
  else localStorage.removeItem(key);
  return { entries: next, raw: saved, status: "mergedConflict" } as const;
}
