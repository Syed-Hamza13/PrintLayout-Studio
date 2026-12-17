import { SCALING_MODES, type LayoutConfig, type PageRotation, type RotationConfig, type ScalingConfig } from '@printlayout/shared';
import { CheckboxRow, NumberField, Segmented } from '../common/ui';

interface Props {
  config: LayoutConfig;
  setScaling: (partial: Partial<ScalingConfig>) => void;
  setRotation: (partial: Partial<RotationConfig>) => void;
  selectedPages: number[];
}

const ROTATIONS: { value: PageRotation; label: string }[] = [
  { value: 0, label: '0°' },
  { value: 90, label: '90°' },
  { value: 180, label: '180°' },
  { value: 270, label: '270°' },
];

export function ScalingPanel({ config, setScaling, setRotation, selectedPages }: Props) {
  const perPage = config.rotation.perPage;
  const overridden = Object.keys(perPage).filter((key) => perPage[key] !== 0);

  return (
    <div className="space-y-4">
      <Segmented
        label="Page scaling mode"
        value={config.scaling.mode}
        onChange={(mode) => setScaling({ mode })}
        options={SCALING_MODES.map((mode) => ({ value: mode.id, label: mode.label, title: mode.hint }))}
        hint={SCALING_MODES.find((mode) => mode.id === config.scaling.mode)?.hint ?? ''}
      />

      {config.scaling.mode === 'custom' && (
        <NumberField
          fieldId="scaling.customPercent"
          label="Scale"
          value={config.scaling.customPercent}
          min={5}
          max={400}
          step={5}
          suffix="%"
          onChange={(customPercent) => setScaling({ customPercent })}
          hint="100% prints the PDF at its own size."
        />
      )}

      {config.scaling.mode === 'fill' && (
        <CheckboxRow
          label="Allow cropping when a page is trimmed to fill its cell"
          checked={config.scaling.allowCrop}
          onChange={(allowCrop) => setScaling({ allowCrop })}
          hint="Off means fill falls back to fit, so nothing is cut off."
        />
      )}

      <p className="rounded-lg bg-ink-50 px-3 py-2 text-xs text-ink-600">
        Pages are never stretched. Width and height always scale by the same factor, so the original proportions hold.
      </p>

      <div className="space-y-2.5">
        <p className="field-label">Rotation</p>
        <CheckboxRow
          label="Detect each page’s own orientation"
          checked={config.rotation.autoDetectOrientation}
          onChange={(autoDetectOrientation) => setRotation({ autoDetectOrientation })}
          hint="Reads the /Rotate flag stored in the PDF, so pages that are sideways in the file still print upright."
        />
        <CheckboxRow
          label="Rotate pages to suit their cell"
          checked={config.rotation.autoRotateLandscape}
          disabled={!config.rotation.autoDetectOrientation}
          onChange={(autoRotateLandscape) => setRotation({ autoRotateLandscape })}
          hint="Turns a landscape page sideways when its cell is tall, which uses more of the sheet."
        />
        <Segmented<PageRotation>
          label="Rotate every page"
          value={config.rotation.fixedRotation}
          onChange={(fixedRotation) => setRotation({ fixedRotation })}
          options={ROTATIONS}
          hint="Applied on top of the page’s own rotation."
        />
      </div>

      <div className="space-y-2">
        <p className="field-label">Rotate individual pages</p>
        {overridden.length > 0 && (
          <p className="text-xs text-ink-500">
            {overridden.length} page(s) overridden:{' '}
            {overridden
              .sort((a, b) => Number(a) - Number(b))
              .map((key) => `P${key} ${perPage[key]}°`)
              .join(', ')}
          </p>
        )}
        <div className="scroll-thin max-h-56 space-y-1.5 overflow-y-auto pr-1">
          {selectedPages.slice(0, 200).map((pageNumber) => {
            const value = perPage[String(pageNumber)] ?? 0;
            return (
              <div key={pageNumber} className="flex items-center gap-2">
                <span className="w-14 shrink-0 text-xs font-semibold text-ink-600">Page {pageNumber}</span>
                <select
                  className="input-base py-1 text-xs"
                  value={String(value)}
                  aria-label={`Rotation for page ${pageNumber}`}
                  onChange={(event) => {
                    const angle = Number(event.target.value) as PageRotation;
                    const next = { ...perPage };
                    if (angle === 0) delete next[String(pageNumber)];
                    else next[String(pageNumber)] = angle;
                    setRotation({ perPage: next });
                  }}
                >
                  {ROTATIONS.map((rotation) => (
                    <option key={rotation.value} value={rotation.value}>
                      {rotation.label}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </div>
        {selectedPages.length > 200 && (
          <p className="text-xs text-amber-700">Showing the first 200 pages. Use "Rotate every page" for larger documents.</p>
        )}
      </div>
    </div>
  );
}
