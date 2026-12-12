import type { BackSideRotation, DuplexConfig, DuplexFlip, LayoutConfig } from '@printlayout/shared';
import { CheckboxRow, Hint, Segmented, SelectField } from '../common/ui';

interface Props {
  config: LayoutConfig;
  setDuplex: (partial: Partial<DuplexConfig>) => void;
  backSideIsRotated: boolean;
}

export function DuplexPanel({ config, setDuplex, backSideIsRotated }: Props) {
  const duplex = config.duplex;

  return (
    <div className="space-y-3.5">
      <CheckboxRow
        label="Print on both sides of the sheet"
        checked={duplex.enabled}
        onChange={(enabled) => setDuplex({ enabled })}
        hint="Booklet mode always produces fronts and backs, whether or not this is on."
      />

      <Segmented<DuplexFlip>
        label="Paper flip direction"
        value={duplex.flip}
        onChange={(flip) => setDuplex({ flip })}
        options={[
          { value: 'long-edge', label: 'Flip on long edge', title: 'Turns like a normal book.' },
          { value: 'short-edge', label: 'Flip on short edge', title: 'Turns like a calendar, upside-down backs on portrait paper.' },
        ]}
        hint="Match the option your printer driver shows. Printers differ, so the preview keeps the backs readable for the choice you make."
      />

      <SelectField<BackSideRotation>
        label="Back-side rotation"
        value={duplex.backSideRotation}
        onChange={(backSideRotation) => setDuplex({ backSideRotation })}
        options={[
          { value: 'auto', label: 'Auto (recommended)' },
          { value: 'none', label: 'Never rotate backs' },
          { value: '180', label: 'Always rotate backs 180°' },
        ]}
        hint={
          duplex.backSideRotation === 'auto'
            ? `Auto currently turns the backs ${backSideIsRotated ? 'upside down' : 'keeps them upright'} for this sheet shape and flip direction.`
            : 'Use this when your printer feeds the paper the other way round.'
        }
      />

      <div className="space-y-2 rounded-lg bg-ink-50 p-3">
        <p className="field-label">Manual duplex</p>
        <CheckboxRow
          label="My printer cannot turn paper over automatically"
          checked={duplex.manual}
          onChange={(manual) => setDuplex({ manual })}
          hint="Creates two PDFs — fronts only and backs only — and explains how to re-insert the stack."
        />
        {duplex.manual && (
          <>
            <CheckboxRow
              label="Reverse the order of the back-side sheets"
              checked={duplex.reverseBackOrder}
              onChange={(reverseBackOrder) => setDuplex({ reverseBackOrder })}
              hint="Needed when the printer returns the stack face-up instead of face-down."
            />
            <Hint text="Print the fronts, keep the stack order and orientation, re-insert it, then print the backs file. Test with two sheets first." />
          </>
        )}
      </div>
    </div>
  );
}
