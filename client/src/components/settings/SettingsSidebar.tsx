import { BookOpenText, Bookmark, Crop, Layers, Printer, Rotate3d, Ruler, ScanText } from 'lucide-react';
import {
  COPIES_PER_SHEET_OPTIONS,
  formatSize,
  getPreset,
  needsBackSideRotation,
  resolveSheetSize,
  type ImpositionPlan,
  type LayoutConfig,
  type LayoutTemplate,
  type MarksConfig,
} from '@printlayout/shared';
import type { ConfigController } from '../../hooks/use-config';
import type { TemplatesController } from '../../hooks/use-templates';
import { Segmented } from '../common/ui';
import { SheetPanel } from './SheetPanel';
import { NupPanel } from './NupPanel';
import { BookletPanel } from './BookletPanel';
import { PageRangePanel } from './PageRangePanel';
import { SpacingPanel } from './SpacingPanel';
import { ScalingPanel } from './ScalingPanel';
import { DuplexPanel } from './DuplexPanel';
import { MarksPanel } from './MarksPanel';
import { TemplatesPanel } from './TemplatesPanel';
import { SettingsSection } from './SettingsSection';

interface Props {
  controls: ConfigController;
  templatesCtrl: TemplatesController;
  onApplyTemplate: (template: LayoutTemplate) => void;
  plan: ImpositionPlan | null;
  pageCount: number;
}

const MARK_KEYS: (keyof MarksConfig)[] = [
  'crop',
  'fold',
  'registration',
  'center',
  'bleedGuides',
  'sheetLabels',
  'pageLabels',
];

export function SettingsSidebar({ controls, templatesCtrl, onApplyTemplate, plan, pageCount }: Props) {
  const { config } = controls;
  const sheetSize = plan?.sheetSize ?? resolveSheetSize(config.sheet, config.unit);
  const preset = getPreset(config.sheet.presetId);
  const selectedPages = plan?.requestedSourcePages ?? [];

  const sheetSummary = `${preset ? preset.name : 'Custom'} · ${formatSize(sheetSize.width, sheetSize.height, config.unit)}`;
  const modeSummary =
    config.mode === 'booklet'
      ? `${plan?.sheets.length ?? 0} sheet(s) of ${config.booklet.autoSignature ? 'auto' : `${config.booklet.signatureSize}-page`} signature`
      : `${config.nup.pagesPerSheet} page(s) per sheet`;
  const marksOn = MARK_KEYS.filter((key) => config.marks[key] === true).length;
  const activeTemplate = templatesCtrl.templates.find((item) => item.id === templatesCtrl.activeTemplateId);
  const templatesSummary = activeTemplate
    ? activeTemplate.name
    : templatesCtrl.templates.length > 0
      ? `${templatesCtrl.templates.length} saved`
      : 'none saved';

  return (
    <div className="space-y-2.5">
      <SettingsSection sectionId="templates" title="Templates" summary={templatesSummary} icon={<Bookmark size={16} />} defaultOpen>
        <TemplatesPanel config={config} templatesCtrl={templatesCtrl} onApply={onApplyTemplate} />
      </SettingsSection>

      <Segmented
        value={config.mode}
        onChange={controls.setMode}
        options={[
          { value: 'nup', label: 'N-up printing', title: 'Put several consecutive pages on one sheet.' },
          { value: 'booklet', label: 'Booklet (imposition)', title: 'Reorder pages so folded sheets read in sequence.' },
        ]}
        className="rounded-xl border border-ink-200 bg-white p-1 shadow-sm"
      />

      <SettingsSection sectionId="layout" title="Layout" summary={modeSummary} icon={<Layers size={16} />} defaultOpen>
        {config.mode === 'nup' ? (
          <NupPanel config={config} setNup={controls.setNup} />
        ) : (
          <BookletPanel
            config={config}
            setBooklet={controls.setBooklet}
            setCreep={(creep) => controls.setSpacing({ creep })}
            selectedPageCount={selectedPages.length}
          />
        )}

        <div className="mt-3.5">
          <Segmented<number>
            label="Copies per sheet"
            value={config.copiesPerSheet}
            onChange={controls.setCopies}
            options={COPIES_PER_SHEET_OPTIONS.map((value) => ({
              value,
              label: `${value}x`,
              title: `${value} identical form${value > 1 ? 's' : ''} on one physical sheet.`,
            }))}
            hint={
              config.copiesPerSheet > 1
                ? `Work-and-turn style: ${config.copiesPerSheet} identical forms are tiled on every sheet with a dashed cut line between them, so one sheet becomes ${config.copiesPerSheet} booklets.`
                : 'One form per sheet. Choose 2x or 4x to tile identical copies and cut them apart.'
            }
          />
        </div>
      </SettingsSection>

      <SettingsSection sectionId="sheet" title="Sheet size" summary={sheetSummary} icon={<Ruler size={16} />} defaultOpen>
        <SheetPanel config={config} setSheet={controls.setSheet} setUnit={controls.setUnit} />
      </SettingsSection>

      <SettingsSection
        sectionId="pages"
        title="Pages to print"
        summary={plan ? `${plan.requestedSourcePages.length} of ${pageCount} selected` : 'Waiting for a PDF'}
        icon={<BookOpenText size={16} />}
      >
        <PageRangePanel config={config} pageCount={pageCount} setPageSelection={controls.setPageSelection} />
      </SettingsSection>

      <SettingsSection
        sectionId="spacing"
        title="Margins, gutters and alignment"
        summary={`${config.spacing.marginTop}/${config.spacing.marginRight}/${config.spacing.marginBottom}/${config.spacing.marginLeft} ${config.unit} margins`}
        icon={<Crop size={16} />}
      >
        <SpacingPanel config={config} setSpacing={controls.setSpacing} setAlignment={controls.setAlignment} />
      </SettingsSection>

      <SettingsSection sectionId="scaling" title="Scaling and rotation" summary={config.scaling.mode} icon={<Rotate3d size={16} />}>
        <ScalingPanel
          config={config}
          setScaling={controls.setScaling}
          setRotation={controls.setRotation}
          selectedPages={selectedPages}
        />
      </SettingsSection>

      <SettingsSection
        sectionId="duplex"
        title="Double-sided printing"
        summary={
          config.mode === 'booklet'
            ? 'booklet prints both faces'
            : config.duplex.enabled
              ? `both sides · ${config.duplex.flip}`
              : 'single sided'
        }
        icon={<Printer size={16} />}
      >
        <DuplexPanel
          config={config}
          setDuplex={controls.setDuplex}
          backSideIsRotated={needsBackSideRotation(config, sheetSize)}
        />
      </SettingsSection>

      <SettingsSection
        sectionId="marks"
        title="Printing marks"
        summary={marksOn === 0 ? 'none enabled' : `${marksOn} enabled`}
        icon={<ScanText size={16} />}
      >
        <MarksPanel config={config} setMarks={controls.setMarks} setBleed={controls.setBleed} />
      </SettingsSection>
    </div>
  );
}

/** Kept for the reset confirmation text in the top bar. */
export function describeConfig(config: LayoutConfig): string {
  const preset = getPreset(config.sheet.presetId);
  return `${config.mode === 'booklet' ? 'Booklet' : `${config.nup.pagesPerSheet}-up`} on ${preset ? preset.name : 'custom'} paper`;
}
