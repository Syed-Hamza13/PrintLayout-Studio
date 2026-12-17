export type SettingSectionId = 'templates' | 'layout' | 'sheet' | 'pages' | 'spacing' | 'scaling' | 'duplex' | 'marks';

export interface SettingFocusTarget {
  section: SettingSectionId;
  field?: string;
}

const FOCUS_EVENT = 'printlayout:focus-setting';
const HIGHLIGHT_CLASSES = ['ring-2', 'ring-amber-500', 'ring-offset-2', 'border-amber-500'];

const SECTION_BY_PREFIX: Record<string, SettingSectionId> = {
  marks: 'marks',
  bleed: 'marks',
  sheet: 'sheet',
  spacing: 'spacing',
  alignment: 'spacing',
  scaling: 'scaling',
  rotation: 'scaling',
  duplex: 'duplex',
  booklet: 'layout',
  nup: 'layout',
  copiesPerSheet: 'layout',
  mode: 'layout',
  pageSelection: 'pages',
};

/** Maps either a dot-separated field path (from API errors) or a warning message to a UI field. */
export function resolveSettingTarget(message: string, explicitField?: string): SettingFocusTarget | null {
  const fromPath = (fieldPath: string): SettingFocusTarget | null => {
    const clean = fieldPath.trim();
    if (!clean) return null;
    const prefix = clean.split('.')[0];
    const section = SECTION_BY_PREFIX[prefix];
    if (!section) return null;
    return { section, field: clean };
  };

  if (explicitField) {
    const resolved = fromPath(explicitField);
    if (resolved) return resolved;
  }

  const quotedMatch = message.match(/Layout setting "([^"]+)"/i);
  if (quotedMatch?.[1]) {
    const resolved = fromPath(quotedMatch[1]);
    if (resolved) return resolved;
  }

  const text = message.toLowerCase();
  if (text.includes('custom sheet')) return { section: 'sheet', field: 'sheet.customWidth' };
  if (text.includes('margins and gutters')) return { section: 'spacing', field: 'spacing.marginTop' };
  if (text.includes('double-sided printing')) return { section: 'duplex' };
  if (text.includes('fold marks')) return { section: 'marks' };
  if (text.includes('cropping') || text.includes('larger than their cell')) return { section: 'scaling' };
  if (text.includes('blank page') || text.includes('empty face') || text.includes('partially full')) {
    return { section: 'layout' };
  }
  if (/page \d+ is missing/.test(text) || text.includes('page range')) {
    return { section: 'pages', field: 'pageSelection.range' };
  }
  return null;
}

export function requestFocusSetting(target: SettingFocusTarget): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<SettingFocusTarget>(FOCUS_EVENT, { detail: target }));
}

export function subscribeFocusSetting(handler: (target: SettingFocusTarget) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<SettingFocusTarget>).detail;
    if (detail) handler(detail);
  };
  window.addEventListener(FOCUS_EVENT, listener);
  return () => window.removeEventListener(FOCUS_EVENT, listener);
}

/** Expands the owning SettingsSection, scrolls to the target field, focuses it, and flashes a ring. */
export function applySettingFocus(target: SettingFocusTarget): void {
  const attempt = (triesLeft: number) => {
    // Prefer a visible container (handles hidden desktop sidebar vs open mobile drawer cleanly).
    const sections = Array.from(
      document.querySelectorAll<HTMLDetailsElement>(`[data-setting-section="${target.section}"]`),
    );
    const sectionEl = sections.find((el) => el.offsetParent !== null) ?? sections[0] ?? null;

    if (!sectionEl) {
      if (triesLeft > 0) window.setTimeout(() => attempt(triesLeft - 1), 40);
      return;
    }

    sectionEl.open = true;

    let focusEl: HTMLElement = sectionEl;
    if (target.field) {
      const candidates = Array.from(
        document.querySelectorAll<HTMLElement>(`[data-setting-field="${target.field}"]`),
      );
      const visibleField = candidates.find((el) => el.offsetParent !== null) ?? candidates[0] ?? null;
      if (visibleField) focusEl = visibleField;
    }

    window.requestAnimationFrame(() => {
      focusEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      try {
        focusEl.focus({ preventScroll: true });
      } catch {
        // Non-focusable wrappers still scroll & highlight cleanly.
      }
      focusEl.classList.add(...HIGHLIGHT_CLASSES);
      window.setTimeout(() => {
        focusEl.classList.remove(...HIGHLIGHT_CLASSES);
      }, 2400);
    });
  };

  attempt(4);
}
