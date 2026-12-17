import { normalizeColor, type LayoutConfig, type MarksConfig } from '@printlayout/shared';
import { CheckboxRow, NumberField } from '../common/ui';

interface Props {
  config: LayoutConfig;
  setMarks: (partial: Partial<MarksConfig>) => void;
  setBleed: (bleed: number) => void;
}

const MARK_TOGGLES: { key: keyof MarksConfig; label: string; hint: string }[] = [
  { key: 'crop', label: 'Crop marks', hint: 'Corner ticks showing where to trim.' },
  { key: 'fold', label: 'Fold marks', hint: 'Ticks at the centre fold of a booklet.' },
  { key: 'registration', label: 'Registration marks', hint: 'Target circles for colour alignment.' },
  { key: 'center', label: 'Center marks', hint: 'Small crosses at the sheet centre.' },
  { key: 'bleedGuides', label: 'Bleed guides', hint: 'Dashed box at the bleed limit.' },
  { key: 'sheetLabels', label: 'Sheet number', hint: 'Prints “Sheet 1 of 4 (front)” on each sheet (off by default).' },
  { key: 'pageLabels', label: 'Page number', hint: 'Prints the source page number (P1, P2…) under each page (off by default).' },
];

export function MarksPanel({ config, setMarks, setBleed }: Props) {
  const marks = config.marks;
  const unit = config.unit;
  const step = unit === 'in' ? 0.02 : unit === 'cm' ? 0.05 : unit === 'pt' ? 1 : 0.5;
  const sizeMin = unit === 'in' ? 0.02 : unit === 'cm' ? 0.05 : unit === 'pt' ? 1 : 0.5;
  const thicknessMin = unit === 'in' ? 0.001 : unit === 'cm' ? 0.005 : unit === 'pt' ? 0.1 : 0.05;
  const thicknessStep = unit === 'in' ? 0.005 : unit === 'cm' ? 0.01 : unit === 'pt' ? 0.25 : 0.05;

  return (
    <div className="space-y-3.5">
      <div className="grid gap-2.5 sm:grid-cols-2">
        {MARK_TOGGLES.map((toggle) => (
          <CheckboxRow
            key={toggle.key}
            label={toggle.label}
            hint={toggle.hint}
            checked={marks[toggle.key] as boolean}
            onChange={(value) => setMarks({ [toggle.key]: value } as Partial<MarksConfig>)}
          />
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <NumberField fieldId="marks.size" label="Mark size" value={marks.size} min={sizeMin} step={step} suffix={unit} onChange={(size) => setMarks({ size })} />
        <NumberField fieldId="marks.offset" label="Mark offset" value={marks.offset} min={0} step={step} suffix={unit} onChange={(offset) => setMarks({ offset })} />
        <NumberField fieldId="marks.thickness" label="Line thickness" value={marks.thickness} min={thicknessMin} step={thicknessStep} suffix={unit} onChange={(thickness) => setMarks({ thickness })} />
        <NumberField
          fieldId="bleed"
          label="Bleed"
          value={config.bleed}
          min={0}
          step={step}
          suffix={unit}
          onChange={setBleed}
          hint="How far content runs past the trim line."
        />
      </div>

      <div className="flex items-end gap-2.5">
        <div className="space-y-1">
          <span className="field-label">Mark colour</span>
          <input
            type="color"
            className="h-9 w-16 cursor-pointer rounded-lg border border-ink-200 bg-white p-1"
            value={normalizeColor(marks.color)}
            aria-label="Printing mark colour"
            onChange={(event) => setMarks({ color: event.target.value })}
          />
        </div>
        <p className="pb-1 text-xs text-ink-500">
          Marks are drawn outside the page boxes whenever there is room, and are skipped where they would fall on
          your content.
        </p>
      </div>
    </div>
  );
}
