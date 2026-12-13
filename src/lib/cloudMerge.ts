import type { Txn } from "./types";
import { dedupeImportedTxns, mergeImportedTxns } from "./finance/dedupe";
import type { CloudData } from "./store";
import { queueVaultConflict } from "./vaultConflicts";

const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((value, i) => equal(value, b[i]));
  }
  if (object(a) && object(b)) {
    // JSONB can reorder fields, and JSON serialization omits undefined values.
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((key) => equal(a[key], b[key]));
  }
  return false;
}

function recordTime(value: unknown): number | undefined {
  if (!object(value)) return;
  const time = value.updatedAt;
  const parsed = typeof time === "string" ? Date.parse(time) : time;
  return typeof parsed === "number" && Number.isFinite(parsed) ? parsed : undefined;
}

function arrayKey(value: unknown, field: string): string {
  if (field === "tasks" && object(value) && typeof value.sharedId === "string") return value.sharedId;
  if (field === "txns" && object(value)) {
    if (typeof value.importKey === "string" && value.importKey) return `import:${value.importKey}`;
    if (typeof value.id === "string") return `id:${value.id}`;
  }
  if (object(value) && typeof value.id === "string") return value.id;
  if (field === "weights" && object(value) && typeof value.date === "string") return value.date;
  return JSON.stringify(value);
}

function merge(local: unknown, remote: unknown, base: unknown, hasBase: boolean, field: string): unknown {
  // Different import IDs must meet even when one entire array matches the baseline.
  if (field !== "txns" || !Array.isArray(local) || !Array.isArray(remote)) {
    if (equal(local, remote) || (hasBase && equal(remote, base))) return local;
    if (hasBase && equal(local, base)) return remote;
  } else if (local === remote) return local;
  // A missing record without a baseline could be a deletion or a new entry.
  if (remote === undefined) return local;
  if (local === undefined) return remote;

  if (Array.isArray(local) && Array.isArray(remote)) {
    const index = (rows: unknown[]) => new Map(rows.map((row) => [arrayKey(row, field), row]));
    const mine = index(local);
    const theirs = index(remote);
    const before = index(Array.isArray(base) ? base : []);
    return [...new Set([...theirs.keys(), ...mine.keys()])]
      .map((key) => {
        const a = mine.get(key);
        const b = theirs.get(key);
        if (field === "txns" && object(a) && object(b) &&
            typeof a.id === "string" && typeof b.id === "string" && a.id !== b.id) {
          return mergeImportedTxns([a, b] as unknown as Txn[], before.get(key) as Txn | undefined);
        }
        return merge(a, b, before.get(key), hasBase, field);
      })
      .filter((row) => row !== undefined);
  }
  if (object(local) && object(remote)) {
    const localTime = recordTime(local);
    const remoteTime = recordTime(remote);
    if (localTime !== undefined && remoteTime !== undefined && localTime !== remoteTime) {
      return localTime > remoteTime ? local : remote;
    }

    const before = object(base) ? base : {};
    return Object.fromEntries([...new Set([...Object.keys(remote), ...Object.keys(local)])]
      .map((key) => [key, merge(local[key], remote[key], before[key], hasBase, key)])
      .filter(([, value]) => value !== undefined));
  }

  // Both sides changed a value without an edit timestamp. Preserve the pending local value.
  return local;
}

export function cleanCloudImports(data: CloudData): CloudData {
  if (!Array.isArray(data.txns)) return data;
  const txns = dedupeImportedTxns(data.txns);
  return txns === data.txns ? data : { ...data, txns };
}

export function mergeCloudData(local: CloudData, remote: CloudData, base?: CloudData): CloudData {
  if (typeof local.vaultBlob === "string" && typeof remote.vaultBlob === "string" &&
      local.vaultBlob !== remote.vaultBlob &&
      local.vaultBlob !== base?.vaultBlob && remote.vaultBlob !== base?.vaultBlob) {
    // Without a baseline (e.g. after a dirty restart), preserve both copies.
    // Persist before returning so a storage failure cannot discard the remote vault.
    queueVaultConflict(remote.vaultBlob);
  }
  // Normalize before equality shortcuts and before indexing rows by key.
  local = cleanCloudImports(local);
  remote = cleanCloudImports(remote);
  if (base) base = cleanCloudImports(base);
  // Older snapshots omit newer top-level slices. Omission is not a deletion.
  return Object.fromEntries(Object.keys({ ...local, ...remote }).map((key) => {
    const field = key as keyof CloudData;
    return [key, remote[field] === undefined ? local[field] : merge(local[field], remote[field], base?.[field], !!base, key)];
  })) as unknown as CloudData;
}
