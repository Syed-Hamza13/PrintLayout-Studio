import { useEffect, useState } from 'react';
import { BookOpen, CircleCheck, Download, FileDown, Printer } from 'lucide-react';
import {
  buildPrintInstructions,
  formatFileSize,
  formatSize,
  type ExportScope,
  type ImpositionPlan,
  type LayoutConfig,
  type LayoutTemplate,
} from '@printlayout/shared';
import { ApiError, downloadExport, requestExport, type ExportResponse } from '../../services/api';
import type { TemplatesController } from '../../hooks/use-templates';
import { Badge, Button, Field, Hint, Segmented, Spinner } from '../common/ui';
import { WarningsList, type WarningNotice } from '../preview/WarningsList';

interface Props {
  documentId: string;
  sourceFileName: string;
  config: LayoutConfig;
  plan: ImpositionPlan;
  onOpenBookPreview?: () => void;
  templatesCtrl?: TemplatesController;
  onApplyTemplate?: (template: LayoutTemplate) => void;
}

type ScopeChoice = ExportScope | 'both-files';

const SCOPES: { value: ScopeChoice; label: string; title: string }[] = [
  { value: 'combined', label: 'Full PDF', title: 'Front and back faces in one file, ready for duplex printing.' },
  { value: 'front-only', label: 'Fronts', title: 'Only the front faces — for printers without automatic duplex.' },
  { value: 'back-only', label: 'Backs', title: 'Only the back faces — print these after the fronts are re-inserted.' },
  { value: 'both-files', label: 'Two files', title: 'Download the fronts and the backs as separate PDFs.' },
];

function isRoutineCornerNotice(message: string): boolean {
  const lower = message.toLowerCase();
  return lower.includes('blank page(s) were inserted') || lower.includes('double-sided printing is off');
}

export function ExportPanel({
  documentId,
  sourceFileName,
  config,
  plan,
  onOpenBookPreview,
  templatesCtrl,
  onApplyTemplate,
}: Props) {
  const [scope, setScope] = useState<ScopeChoice>('combined');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<WarningNotice | null>(null);
  const [results, setResults] = useState<ExportResponse[]>([]);
  const [fileName, setFileName] = useState(defaultName(sourceFileName, config, 'combined'));

  useEffect(() => {
    setFileName(defaultName(sourceFileName, config, scope === 'both-files' ? 'combined' : scope));
  }, [sourceFileName, config.mode, config.nup.pagesPerSheet, scope]);

  const instructions = buildPrintInstructions(config, plan);
  const hasBacks = plan.sides.some((entry) => entry.side === 'back');

  useEffect(() => {
    if (!hasBacks && scope !== 'combined') setScope('combined');
  }, [hasBacks, scope]);

  const generate = async () => {
    setError(null);
    setBusy(true);
    try {
      if (scope === 'both-files') {
        const fronts = await requestExport({ documentId, config, scope: 'front-only', fileName: named(fileName, 'fronts') });
        const backs = await requestExport({ documentId, config, scope: 'back-only', fileName: named(fileName, 'backs') });
        setResults([fronts, backs]);
      } else {
        setResults([await requestExport({ documentId, config, scope, fileName })]);
      }
    } catch (cause) {
      if (cause instanceof ApiError) {
        setError({ level: 'warning', message: cause.message, field: cause.field });
      } else {
        setError({
          level: 'warning',
          message: cause instanceof Error ? cause.message : 'The export failed for an unknown reason.',
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const download = async (job: ExportResponse) => {
    setError(null);
    try {
      await downloadExport(job.downloadUrl, job.fileName);
    } catch (cause) {
      setError({
        level: 'warning',
        message: cause instanceof Error ? cause.message : 'The download failed.',
      });
    }
  };

  return (
    <div className="space-y-4">
      {templatesCtrl && onApplyTemplate && templatesCtrl.templates.length > 0 && (
        <Field
          label="Quick apply template"
          htmlFor="export-quick-template"
          hint="Select a saved template to apply its layout & settings before generating."
        >
          <select
            id="export-quick-template"
            className="input-base"
            value={templatesCtrl.activeTemplateId ?? ''}
            onChange={(event) => {
              const found = templatesCtrl.templates.find((item) => item.id === event.target.value);
              if (found) onApplyTemplate(found);
            }}
          >
            <option value="">Choose a saved template…</option>
            {templatesCtrl.templates.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tpl.name}
              </option>
            ))}
          </select>
        </Field>
      )}

      <Segmented<ScopeChoice>
        label="What to generate"
        value={scope}
        onChange={setScope}
        options={SCOPES.map((option) => ({
          ...option,
          disabled: !hasBacks && option.value !== 'combined' && option.value !== 'front-only',
        }))}
        hint={
          hasBacks
          ? (SCOPES.find((option) => option.value === scope)?.title ?? '')
          : 'This layout has no back faces — turn on "Print on both sides" to split fronts and backs.'
        }
      />

      <Field label="Output file name" htmlFor="export-filename">
        <input
          id="export-filename"
          className="input-base"
          value={fileName}
          onChange={(event) => setFileName(event.target.value)}
        />
      </Field>

      <div className="grid gap-2 sm:grid-cols-2">
        <div className="rounded-lg bg-ink-50 px-3 py-2 text-xs text-ink-600">
          Sheets: <strong className="text-ink-900">{plan.sheets.length}</strong> · printed faces:{' '}
          <strong className="text-ink-900">{scope === 'front-only' || scope === 'back-only' ? Math.ceil(plan.sides.length / 2) : plan.sides.length}</strong>
        </div>
        <div className="rounded-lg bg-ink-50 px-3 py-2 text-xs text-ink-600">
          Paper: <strong className="text-ink-900">{formatSize(plan.sheetSize.width, plan.sheetSize.height, config.unit)}</strong> ·{' '}
          {config.mode === 'booklet' ? 'booklet imposition' : `${config.nup.pagesPerSheet}-up`}
        </div>
      </div>

      {config.mode === 'booklet' && onOpenBookPreview && (
        <Button className="w-full" onClick={onOpenBookPreview}>
          <BookOpen size={16} className="text-brand-600" />
          Preview Fold &amp; Flip Book
        </Button>
      )}

      <Button variant="primary" className="w-full" onClick={generate} disabled={busy}>
        {busy ? <Spinner /> : <FileDown size={16} />}
        {busy ? 'Generating PDF…' : 'Generate print-ready PDF'}
      </Button>

      {error && <WarningsList warnings={[]} extra={[error]} />}

      {results.length > 0 && !busy && (
        <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-emerald-900">
            <CircleCheck size={15} /> PDF generated
          </p>
          {results.map((job) => (
            <div key={job.jobId} className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-ink-900">{job.fileName}</p>
                <p className="text-[11px] text-ink-500">
                  {job.sheetCount} sheet(s) · {job.pageCount} page(s) · {job.sheetSize} · {formatFileSize(job.sizeBytes)}
                </p>
              </div>
              <Button variant="primary" size="sm" onClick={() => download(job)}>
                <Download size={14} />
                Download
              </Button>
            </div>
          ))}
          {(() => {
            const exportWarnings = results
              .flatMap((job) => job.warnings)
              .filter((item) => !isRoutineCornerNotice(item.message));
            return exportWarnings.length > 0 ? <WarningsList warnings={exportWarnings} /> : null;
          })()}
        </div>
      )}

      <section className="space-y-2 rounded-xl border border-ink-200 bg-white p-3">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink-900">
          <Printer size={15} className="text-brand-600" /> How to print this
        </h3>
        <p className="text-xs font-medium text-ink-700">{instructions.headline}</p>
        <ol className="space-y-2">
          {instructions.steps.map((step) => (
            <li key={step.title} className="text-xs leading-relaxed text-ink-600">
              <span className="block font-semibold text-ink-800">{step.title}</span>
              {step.detail}
            </li>
          ))}
        </ol>
        {instructions.folding.length > 0 && (
          <div className="space-y-1 border-t border-ink-100 pt-2">
            <p className="field-label">Folding</p>
            {instructions.folding.map((note) => (
              <Hint key={note} text={note} />
            ))}
          </div>
        )}
        {config.duplex.manual && (
          <p className="rounded-lg bg-amber-50 px-2.5 py-2 text-xs text-amber-900">
            Manual duplex: print the fronts first, keep the stack in the same order and facing the same way, re-insert
            it exactly as it came out, then print the backs file. If the backs land in reverse order, switch on
            "Reverse the order of the back-side sheets" and generate again.
          </p>
        )}
        <Badge tone="info">Vectors preserved · no rasterisation</Badge>
      </section>
    </div>
  );
}

function defaultName(sourceFileName: string, config: LayoutConfig, scope: ExportScope): string {
  const base = sourceFileName.replace(/\.pdf$/i, '') || 'document';
  const tag = config.mode === 'booklet' ? 'booklet' : `${config.nup.pagesPerSheet}up`;
  const suffix = scope === 'combined' ? 'imposed' : scope;
  return `${base}-${tag}-${suffix}.pdf`;
}

function named(fileName: string, tag: string): string {
  return `${fileName.replace(/\.pdf$/i, '')}-${tag}.pdf`;
}
