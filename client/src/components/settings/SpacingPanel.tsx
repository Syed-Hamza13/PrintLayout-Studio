import type { LayoutConfig, SpacingConfig } from '@printlayout/shared';
import { CheckboxRow, NumberField, SelectField } from '../common/ui';

interface Props {
  config: LayoutConfig;
  setSpacing: (partial: Partial<SpacingConfig>) => void;
  setAlignment: (partial: Partial<LayoutConfig['alignment']>) => void;
}

export function SpacingPanel({ config, setSpacing, setAlignment }: Props) {
  const spacing = config.spacing;
  const alignment = config.alignment;
  const step = config.unit === 'in' ? 0.05 : 1;
  const unit = config.unit;

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className="field-label">Sheet margins</p>
        <div className="grid grid-cols-2 gap-2.5">
          <NumberField fieldId="spacing.marginTop" label="Top" value={spacing.marginTop} step={step} suffix={unit} onChange={(marginTop) => setSpacing({ marginTop })} />
          <NumberField fieldId="spacing.marginBottom" label="Bottom" value={spacing.marginBottom} step={step} suffix={unit} onChange={(marginBottom) => setSpacing({ marginBottom })} />
          <NumberField fieldId="spacing.marginLeft" label="Left" value={spacing.marginLeft} step={step} suffix={unit} onChange={(marginLeft) => setSpacing({ marginLeft })} />
          <NumberField fieldId="spacing.marginRight" label="Right" value={spacing.marginRight} step={step} suffix={unit} onChange={(marginRight) => setSpacing({ marginRight })} />
        </div>
        <p className="text-xs text-ink-500">
          Keep at least 4–5 mm clear on every edge: most printers cannot print right to the paper edge.
        </p>
      </div>

      <div className="space-y-2">
        <p className="field-label">Spacing between pages</p>
        <div className="grid grid-cols-2 gap-2.5">
          <NumberField fieldId="spacing.gutterH" label="Horizontal gap" value={spacing.gutterH} step={step} suffix={unit} onChange={(gutterH) => setSpacing({ gutterH })} />
          <NumberField fieldId="spacing.gutterV" label="Vertical gap" value={spacing.gutterV} step={step} suffix={unit} onChange={(gutterV) => setSpacing({ gutterV })} />
        </div>
      </div>

      <div className="space-y-2">
        <p className="field-label">Gutters and binding</p>
        <div className="grid grid-cols-2 gap-2.5">
          <NumberField
            label="Inner gutter"
            value={spacing.innerGutter}
            step={step}
            suffix={unit}
            onChange={(innerGutter) => setSpacing({ innerGutter })}
            hint="Extra space down the fold of a booklet."
          />
          <NumberField
            label="Outer gutter"
            value={spacing.outerGutter}
            step={step}
            suffix={unit}
            onChange={(outerGutter) => setSpacing({ outerGutter })}
            hint="Adds to the left and right sheet margins."
          />
          <NumberField
            label="Binding allowance"
            value={spacing.bindingAllowance}
            step={step}
            suffix={unit}
            onChange={(bindingAllowance) => setSpacing({ bindingAllowance })}
            hint="Room for a spiral or glue binding."
          />
          <NumberField
            fieldId="spacing.creep"
            label="Creep compensation"
            value={spacing.creep}
            step={config.unit === 'in' ? 0.02 : 0.2}
            suffix={unit}
            onChange={(creep) => setSpacing({ creep })}
            hint="Only used by booklet mode."
          />
        </div>
      </div>

      <div className="space-y-2">
        <p className="field-label">Alignment inside each cell</p>
        <div className="grid grid-cols-2 gap-2.5">
          <SelectField
            label="Horizontal"
            value={alignment.horizontal}
            onChange={(horizontal) => setAlignment({ horizontal })}
            options={[
              { value: 'left', label: 'Left' },
              { value: 'center', label: 'Centre' },
              { value: 'right', label: 'Right' },
            ]}
          />
          <SelectField
            label="Vertical"
            value={alignment.vertical}
            onChange={(vertical) => setAlignment({ vertical })}
            options={[
              { value: 'top', label: 'Top' },
              { value: 'center', label: 'Centre' },
              { value: 'bottom', label: 'Bottom' },
            ]}
          />
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <CheckboxRow label="Centre horizontally" checked={alignment.centerH} onChange={(centerH) => setAlignment({ centerH })} />
          <CheckboxRow label="Centre vertically" checked={alignment.centerV} onChange={(centerV) => setAlignment({ centerV })} />
        </div>
      </div>
    </div>
  );
}
