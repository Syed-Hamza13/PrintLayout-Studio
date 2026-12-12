import type { ReadingOrder, SizePt } from './types.js';

export interface GridPair {
  columns: number;
  rows: number;
}

/**
 * Picks the factor pair of `count` whose cells best match `targetAspect`, which
 * keeps 6-up as 3x2 on an A4 sheet and 2x3 when the sheet is rotated. Prime counts
 * can only be served by 1xN or Nx1, which is the correct printed behaviour.
 */
export function autoGrid(count: number, area: SizePt, targetAspect?: number): GridPair {
  if (count <= 1) return { columns: 1, rows: 1 };
  const aspect = targetAspect && targetAspect > 0 ? targetAspect : area.width / area.height;

  let best: GridPair = { columns: count, rows: 1 };
  let bestScore = Number.POSITIVE_INFINITY;

  for (let columns = 1; columns <= count; columns += 1) {
    if (count % columns !== 0) continue;
    const rows = count / columns;
    const cellWidth = area.width / columns;
    const cellHeight = area.height / rows;
    if (cellWidth <= 0 || cellHeight <= 0) continue;
    const cellAspect = cellWidth / cellHeight;
    const score = Math.abs(Math.log(cellAspect / aspect));
    // Prefer wider-than-tall grids when two candidates score the same.
    const tieBreak = columns >= rows ? 0 : 0.001;
    if (score + tieBreak < bestScore) {
      bestScore = score + tieBreak;
      best = { columns, rows };
    }
  }

  return best;
}

/** Maps a reading-order slot index to its grid cell. */
export function slotToCell(index: number, columns: number, rows: number, order: ReadingOrder): GridPair {
  switch (order) {
    case 'across_rl':
      return { columns: columns - 1 - (index % columns), rows: Math.floor(index / columns) };
    case 'down_tb':
      return { columns: Math.floor(index / rows), rows: index % rows };
    case 'down_bt':
      return { columns: Math.floor(index / rows), rows: rows - 1 - (index % rows) };
    case 'down_bt_rl':
      return { columns: columns - 1 - Math.floor(index / rows), rows: rows - 1 - (index % rows) };
    case 'across_lr':
    default:
      return { columns: index % columns, rows: Math.floor(index / columns) };
  }
}

export function isValidGrid(columns: number, rows: number): boolean {
  return Number.isInteger(columns) && Number.isInteger(rows) && columns > 0 && rows > 0;
}
