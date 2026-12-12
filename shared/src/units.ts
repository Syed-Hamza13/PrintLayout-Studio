export type Unit = 'mm' | 'cm' | 'in' | 'pt';

export const UNITS: Unit[] = ['mm', 'cm', 'in', 'pt'];

export const UNIT_LABELS: Record<Unit, string> = {
  mm: 'Millimetres',
  cm: 'Centimetres',
  in: 'Inches',
  pt: 'Points',
};

/** 1 inch = 72 PostScript points; ISO paper sizes are defined in millimetres. */
const POINTS_PER_UNIT: Record<Unit, number> = {
  pt: 1,
  mm: 72 / 25.4,
  cm: 72 / 2.54,
  in: 72,
};

export function toPoints(value: number, unit: Unit): number {
  return value * POINTS_PER_UNIT[unit];
}

export function fromPoints(value: number, unit: Unit): number {
  return value / POINTS_PER_UNIT[unit];
}

/** Rounds to the nearest 1/1000 pt, which is far below any printer tolerance. */
export function roundPoints(value: number): number {
  const rounded = Math.round(value * 1000) / 1000;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function formatLength(valuePoints: number, unit: Unit, decimals = 1): string {
  const converted = fromPoints(valuePoints, unit);
  const fixed = converted.toFixed(decimals);
  return unit === 'pt' ? `${fixed} pt` : `${fixed} ${unit}`;
}

export function formatSize(widthPoints: number, heightPoints: number, unit: Unit): string {
  const decimals = unit === 'in' ? 2 : 1;
  return `${fromPoints(widthPoints, unit).toFixed(decimals)} x ${fromPoints(
    heightPoints,
    unit,
  ).toFixed(decimals)} ${unit}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}
