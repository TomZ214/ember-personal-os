import type { Txn } from "../types";

export function mergeImportedTxns(copies: Txn[], base?: Txn): Txn {
  const [winner, ...others] = [...copies].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const result = { ...winner };
  // Prefer a one-sided edit over the baseline. Without edit timestamps,
  // the smallest ID with a nonblank value wins ambiguous conflicts.
  for (const field of ["category", "note"] as const) {
    const donor = others.find((row) => row[field]?.trim() &&
      (!winner[field]?.trim() || (winner[field] === base?.[field] && row[field] !== winner[field])));
    if (donor) result[field] = donor[field];
  }
  return result;
}

/** Keep the smallest ID per complete import key, including its occurrence suffix.
 * Return the original array when clean so sync can detect a repair by reference. */
export function dedupeImportedTxns(txns: Txn[]): Txn[] {
  const winners = new Map<string, number>();
  const duplicates = new Map<string, Txn[]>();
  txns.forEach((txn, index) => {
    const { importKey, id } = txn;
    if (!importKey) return;
    const previous = winners.get(importKey);
    if (previous !== undefined) {
      const copies = duplicates.get(importKey) ?? [txns[previous]];
      copies.push(txn);
      duplicates.set(importKey, copies);
      if (txns[previous].id <= id) return;
    }
    winners.set(importKey, index);
  });
  if (!duplicates.size) return txns;
  const result: Txn[] = [];
  txns.forEach((txn, index) => {
    const copies = txn.importKey && duplicates.get(txn.importKey);
    if (!copies) result.push(txn);
    else if (winners.get(txn.importKey!) === index) result.push(mergeImportedTxns(copies));
  });
  return result;
}
