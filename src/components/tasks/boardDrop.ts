/**
 * Geometry for carrying a card across the task board, kept free of React and
 * the DOM so it can be tested on its own. Boxes are viewport rectangles as
 * getBoundingClientRect() reports them.
 */

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Where a carried card would land. */
export interface BoardTarget {
  column: string;
  /** the card it goes in front of; none means the end of the column */
  beforeId?: string;
}

/** How far a point lies outside a box, 0 when it is inside. */
export function distanceToBox(box: Box, x: number, y: number): number {
  const dx = Math.max(box.left - x, 0, x - box.right);
  const dy = Math.max(box.top - y, 0, y - box.bottom);
  return Math.hypot(dx, dy);
}

/**
 * The column under the point, else the nearest one. A finger that slips into
 * the gap between two columns, below the board or onto the tab bar still
 * means the column it is beside, so a drop never silently does nothing.
 */
export function nearestColumn<T extends { box: Box }>(columns: readonly T[], x: number, y: number): T | undefined {
  let best: T | undefined;
  let bestDistance = Infinity;
  for (const column of columns) {
    const distance = distanceToBox(column.box, x, y);
    if (distance < bestDistance) {
      best = column;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * The card the carried one goes in front of: the first other card whose
 * middle lies below the point. The carried card is skipped, so hovering over
 * the gap it left keeps it where it was.
 */
export function cardBefore(
  cards: readonly { id: string; box: Box }[],
  y: number,
  carriedId: string,
): string | undefined {
  for (const card of cards) {
    if (card.id === carriedId) continue;
    if (y < (card.box.top + card.box.bottom) / 2) return card.id;
  }
  return undefined;
}

/**
 * Auto-scroll step in px per frame for a pointer `depth` px into an edge zone
 * `zone` px wide: gentle where the zone begins, fast at the very edge.
 */
export function edgeStep(depth: number, zone: number, max = 18): number {
  if (depth <= 0 || zone <= 0) return 0;
  return Math.ceil(max * Math.min(1, depth / zone) ** 2);
}

export function sameTarget(a: BoardTarget | null, b: BoardTarget | null): boolean {
  return a === b || (!!a && !!b && a.column === b.column && a.beforeId === b.beforeId);
}
