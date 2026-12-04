/**
 * v2 retired the demo seed. Its original IDs and contents are unavailable,
 * so a display name cannot safely identify a record for removal.
 */
export function purgeSeedData<T extends { seeded?: boolean }>(state: T): T {
  return { ...state, seeded: false };
}
