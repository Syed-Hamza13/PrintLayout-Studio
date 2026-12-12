import { useCallback, useEffect, useState } from 'react';
import {
  cloneConfig,
  defaultConfig,
  fromPoints,
  toPoints,
  type BookletConfig,
  type DuplexConfig,
  type LayoutConfig,
  type MarksConfig,
  type NupConfig,
  type RotationConfig,
  type ScalingConfig,
  type SheetSelection,
  type SpacingConfig,
  type Unit,
} from '@printlayout/shared';

const SESSION_CONFIG_KEY = 'printlayout.session.config.v1';

/** Every number the user types is stored in the active measurement unit. */
const SPACING_KEYS: (keyof SpacingConfig)[] = [
  'marginTop',
  'marginBottom',
  'marginLeft',
  'marginRight',
  'gutterH',
  'gutterV',
  'innerGutter',
  'outerGutter',
  'bindingAllowance',
  'creep',
];
const MARKS_KEYS: readonly ('size' | 'offset' | 'thickness')[] = ['size', 'offset', 'thickness'];

export type SectionSetter<T> = (partial: Partial<T>) => void;

export interface ConfigController {
  config: LayoutConfig;
  setUnit: (unit: Unit) => void;
  setMode: (mode: LayoutConfig['mode']) => void;
  setCopies: (copies: number) => void;
  setSheet: SectionSetter<SheetSelection>;
  setNup: SectionSetter<NupConfig>;
  setBooklet: SectionSetter<BookletConfig>;
  setSpacing: SectionSetter<SpacingConfig>;
  setScaling: SectionSetter<ScalingConfig>;
  setRotation: SectionSetter<RotationConfig>;
  setDuplex: SectionSetter<DuplexConfig>;
  setMarks: SectionSetter<MarksConfig>;
  setAlignment: SectionSetter<LayoutConfig['alignment']>;
  setPageSelection: SectionSetter<LayoutConfig['pageSelection']>;
  setBleed: (bleed: number) => void;
  replace: (next: LayoutConfig) => void;
  reset: () => void;
}

export function mergeWithDefaultConfig(raw: Partial<LayoutConfig> | null | undefined): LayoutConfig {
  const base = defaultConfig();
  if (!raw || typeof raw !== 'object') return base;
  return {
    ...base,
    ...raw,
    sheet: { ...base.sheet, ...raw.sheet },
    nup: { ...base.nup, ...raw.nup },
    booklet: { ...base.booklet, ...raw.booklet },
    spacing: { ...base.spacing, ...raw.spacing },
    alignment: { ...base.alignment, ...raw.alignment },
    scaling: { ...base.scaling, ...raw.scaling },
    rotation: {
      ...base.rotation,
      ...raw.rotation,
      perPage: { ...base.rotation.perPage, ...(raw.rotation?.perPage ?? {}) },
    },
    duplex: { ...base.duplex, ...raw.duplex },
    marks: { ...base.marks, ...raw.marks },
    pageSelection: { ...base.pageSelection, ...raw.pageSelection },
  };
}

function loadSessionConfig(): LayoutConfig {
  try {
    const raw = window.sessionStorage.getItem(SESSION_CONFIG_KEY);
    if (!raw) return defaultConfig();
    return mergeWithDefaultConfig(JSON.parse(raw) as Partial<LayoutConfig>);
  } catch {
    return defaultConfig();
  }
}

function convert(value: number | undefined, from: Unit, to: Unit): number | undefined {
  if (value === undefined) return undefined;
  const points = toPoints(value, from);
  return Math.round(fromPoints(points, to) * 1000) / 1000;
}

export function useConfig(): ConfigController {
  const [config, setConfig] = useState<LayoutConfig>(loadSessionConfig);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(SESSION_CONFIG_KEY, JSON.stringify(config));
    } catch {
      // Ignore storage quota / privacy-mode failures.
    }
  }, [config]);

  const section = useCallback(<T extends object>(key: keyof LayoutConfig): SectionSetter<T> => {
    return (partial: Partial<T>) =>
      setConfig((prev) => ({ ...prev, [key]: { ...(prev[key] as T), ...partial } }) as LayoutConfig);
  }, []);

  const setUnit = useCallback((unit: Unit) => {
    setConfig((prev) => {
      if (prev.unit === unit) return prev;
      const next = cloneConfig(prev);
      next.unit = unit;
      for (const key of SPACING_KEYS) next.spacing[key] = convert(next.spacing[key], prev.unit, unit) ?? 0;
      for (const key of MARKS_KEYS) {
        const value = convert(next.marks[key], prev.unit, unit);
        if (value !== undefined) next.marks[key] = value;
      }
      next.bleed = convert(next.bleed, prev.unit, unit) ?? 0;
      next.sheet.customWidth = convert(next.sheet.customWidth, prev.unit, unit);
      next.sheet.customHeight = convert(next.sheet.customHeight, prev.unit, unit);
      return next;
    });
  }, []);

  const setBleed = useCallback((bleed: number) => setConfig((prev) => ({ ...prev, bleed })), []);
  const setCopies = useCallback((copiesPerSheet: number) => setConfig((prev) => ({ ...prev, copiesPerSheet })), []);
  const replace = useCallback((next: LayoutConfig) => setConfig(mergeWithDefaultConfig(next)), []);
  const reset = useCallback(() => setConfig(defaultConfig()), []);

  return {
    config,
    setUnit,
    setMode: useCallback((mode) => setConfig((prev) => ({ ...prev, mode })), []),
    setCopies,
    setSheet: section<SheetSelection>('sheet'),
    setNup: section<NupConfig>('nup'),
    setBooklet: section<BookletConfig>('booklet'),
    setSpacing: section<SpacingConfig>('spacing'),
    setScaling: section<ScalingConfig>('scaling'),
    setRotation: section<RotationConfig>('rotation'),
    setDuplex: section<DuplexConfig>('duplex'),
    setMarks: section<MarksConfig>('marks'),
    setAlignment: section<LayoutConfig['alignment']>('alignment'),
    setPageSelection: section<LayoutConfig['pageSelection']>('pageSelection'),
    setBleed,
    replace,
    reset,
  };
}
