import { useMemo } from 'react';
import {
  PAPER_GROUPS,
  PAPER_PRESETS,
  UNITS,
  UNIT_LABELS,
  describeOrientation,
  formatSize,
  fromPoints,
  getPreset,
  resolveSheetSize,
  type LayoutConfig,
  type SheetOrientation,
  type SheetSelection,
  type Unit,
} from '@printlayout/shared';
import { Field, NumberField, Segmented, SelectField } from '../common/ui';

interface Props {
  config: LayoutConfig;
  setSheet: (partial: Partial<SheetSelection>) => void;
  setUnit: (unit: Unit) => void;
}

export function SheetPanel({ config, setSheet, setUnit }: Props) {
  const sheetSize = useMemo(() => resolveSheetSize(config.sheet, config.unit), [config.sheet, config.unit]);
  const preset = getPreset(config.sheet.presetId);
  const isCustom = config.sheet.presetId === 'custom';

  return (
    <div className="space-y-3.5">
      <Field
        label="Physical sheet size"
        hint={
          preset
            ? `${preset.name} is ${preset.width} × ${preset.height} ${preset.sourceUnit} before the orientation is applied.`
            : 'Type the width and height of the paper you will load in the printer.'
        }
      >
        <select
          className="input-base"
          value={config.sheet.presetId}
          onChange={(event) => {
            const presetId = event.target.value;
            if (presetId !== 'custom' || config.sheet.customWidth) {
              setSheet({ presetId });
              return;
            }
            const seed = (points: number) =>
              Number(fromPoints(points, config.unit).toFixed(config.unit === 'in' ? 2 : 1));
            setSheet({ presetId, customWidth: seed(sheetSize.width), customHeight: seed(sheetSize.height) });
          }}
        >
          {PAPER_GROUPS.map((group) => (
            <optgroup key={group.id} label={group.label}>
              {PAPER_PRESETS.filter((paper) => paper.group === group.id).map((paper) => (
                <option key={paper.id} value={paper.id}>
                  {paper.name}
                </option>
              ))}
            </optgroup>
          ))}
          <option value="custom">Custom size…</option>
        </select>
      </Field>

      {isCustom && (
        <div className="grid grid-cols-2 gap-2.5">
          <NumberField
            fieldId="sheet.customWidth"
            label="Sheet width"
            value={config.sheet.customWidth ?? 0}
            min={config.unit === 'in' ? 0.25 : config.unit === 'cm' ? 1 : 10}
            step={config.unit === 'in' ? 0.25 : config.unit === 'cm' ? 0.5 : 1}
            suffix={config.unit}
            onChange={(customWidth) => setSheet({ customWidth })}
          />
          <NumberField
            fieldId="sheet.customHeight"
            label="Sheet height"
            value={config.sheet.customHeight ?? 0}
            min={config.unit === 'in' ? 0.25 : config.unit === 'cm' ? 1 : 10}
            step={config.unit === 'in' ? 0.25 : config.unit === 'cm' ? 0.5 : 1}
            suffix={config.unit}
            onChange={(customHeight) => setSheet({ customHeight })}
          />
        </div>
      )}

      <Segmented<SheetOrientation>
        label="Sheet orientation"
        value={config.sheet.orientation}
        onChange={(orientation) => setSheet({ orientation })}
        options={[
          { value: 'portrait', label: 'Portrait' },
          { value: 'landscape', label: 'Landscape' },
        ]}
        hint="This is the physical sheet, not the size of the PDF pages."
      />

      <SelectField<Unit>
        label="Measurement unit"
        value={config.unit}
        onChange={setUnit}
        options={UNITS.map((unit) => ({ value: unit, label: UNIT_LABELS[unit] }))}
        hint="Switching the unit converts every number you already typed."
      />

      <p className="rounded-lg bg-ink-50 px-3 py-2 text-xs text-ink-600">
        Output sheet: <strong className="font-semibold text-ink-900">{formatSize(sheetSize.width, sheetSize.height, config.unit)}</strong>{' '}
        · {describeOrientation(sheetSize)}
      </p>
    </div>
  );
}
