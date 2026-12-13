import type { Txn } from "../types";

/** Keep the smallest ID per complete import key, including its occurrence suffix.
 * Return the original array when clean so sync can detect a repair by reference. */
export function dedupeImportedTxns(txns: Txn[]): Txn[] {
  const winners = new Map<string, number>();
  let duplicate = false;
  txns.forEach(({ importKey, id }, index) => {
    if (!importKey) return;
    const previous = winners.get(importKey);
    if (previous !== undefined) {
      duplicate = true;
      if (txns[previous].id <= id) return;
    }
    winners.set(importKey, index);
  });
  return duplicate
    ? txns.filter(({ importKey }, index) => !importKey || winners.get(importKey) === index)
    : txns;
}
