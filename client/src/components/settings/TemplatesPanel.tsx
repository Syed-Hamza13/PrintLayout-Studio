import { useState } from 'react';
import { BookmarkPlus, Check, RefreshCw, Trash2 } from 'lucide-react';
import type { LayoutConfig, LayoutTemplate } from '@printlayout/shared';
import type { TemplatesController } from '../../hooks/use-templates';
import { Button, IconButton } from '../common/ui';

interface Props {
  config: LayoutConfig;
  templatesCtrl: TemplatesController;
  onApply: (template: LayoutTemplate) => void;
}

export function describeTemplateSummary(cfg: LayoutConfig): string {
  const sheet = cfg.sheet.presetId === 'custom' ? 'Custom' : cfg.sheet.presetId;
  if (cfg.mode === 'booklet') {
    const perSide = cfg.booklet.pagesPerSide || 2;
    const style =
      perSide === 4 || perSide === 8
        ? (cfg.booklet.sheetStyle ?? 'fold') === 'fold'
          ? 'Fold'
          : 'Cut & nest'
        : 'Spread';
    return `Booklet · ${perSide}/side ${style} · ${sheet}`;
  }
  return `${cfg.nup.pagesPerSheet}-up · ${sheet} ${cfg.sheet.orientation}`;
}

export function TemplatesPanel({ config, templatesCtrl, onApply }: Props) {
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const activeTemplate = templatesCtrl.templates.find((item) => item.id === templatesCtrl.activeTemplateId) ?? null;

  const submitSave = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    const created = await templatesCtrl.create(trimmed, config);
    if (created) {
      setName('');
      setNaming(false);
      setSavedNotice(`Saved "${created.name}"`);
      window.setTimeout(() => setSavedNotice(null), 2500);
    }
  };

  const handleOverwrite = async () => {
    if (!activeTemplate) return;
    const updated = await templatesCtrl.overwrite(activeTemplate.id, config);
    if (updated) {
      setSavedNotice(`Updated "${updated.name}"`);
      window.setTimeout(() => setSavedNotice(null), 2500);
    }
  };

  return (
    <div className="space-y-3">
      {!naming ? (
        <div className="flex flex-wrap gap-1.5">
          <Button
            size="sm"
            variant="primary"
            className="flex-1"
            onClick={() => {
              setName('');
              setNaming(true);
            }}
            disabled={templatesCtrl.busy}
          >
            <BookmarkPlus size={14} />
            Save as template
          </Button>
          {activeTemplate && (
            <Button
              size="sm"
              onClick={handleOverwrite}
              disabled={templatesCtrl.busy}
              title={`Save current changes back into "${activeTemplate.name}"`}
            >
              <RefreshCw size={13} />
              Update
            </Button>
          )}
        </div>
      ) : (
        <form onSubmit={submitSave} className="space-y-2 rounded-lg border border-brand-200 bg-brand-50/60 p-2.5">
          <label htmlFor="new-template-name" className="field-label block text-brand-800">
            Template name
          </label>
          <input
            id="new-template-name"
            type="text"
            autoFocus
            maxLength={80}
            className="input-base"
            placeholder="e.g. 8-page Quarto A4"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <div className="flex items-center gap-1.5">
            <Button type="submit" size="sm" variant="primary" disabled={templatesCtrl.busy || !name.trim()}>
              Save
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setNaming(false);
                setName('');
              }}
              disabled={templatesCtrl.busy}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}

      {savedNotice && (
        <p className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-800">
          <Check size={13} />
          {savedNotice}
        </p>
      )}

      {templatesCtrl.error && (
        <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900">{templatesCtrl.error}</p>
      )}

      {templatesCtrl.loading ? (
        <p className="text-xs text-ink-500">Loading saved templates…</p>
      ) : templatesCtrl.templates.length === 0 ? (
        <p className="text-xs leading-relaxed text-ink-500">
          No saved templates yet. Arrange your layout, paper size, and marks, then save them as a template for 1-click
          reuse on future PDFs.
        </p>
      ) : (
        <div className="max-h-48 space-y-1.5 overflow-y-auto pr-0.5 scroll-thin">
          {templatesCtrl.templates.map((tpl) => {
            const isActive = tpl.id === templatesCtrl.activeTemplateId;
            return (
              <div
                key={tpl.id}
                className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 transition ${
                  isActive
                    ? 'border-brand-400 bg-brand-50/70'
                    : 'border-ink-200 bg-white hover:border-brand-300 hover:bg-ink-50/60'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onApply(tpl)}
                  className="min-w-0 flex-1 text-left"
                  title="Click to apply all settings from this template"
                >
                  <span className="block truncate text-xs font-semibold text-ink-900">{tpl.name}</span>
                  <span className="block truncate text-[11px] text-ink-500">
                    {describeTemplateSummary(tpl.config)}
                  </span>
                </button>
                <IconButton
                  label={`Delete template ${tpl.name}`}
                  onClick={() => void templatesCtrl.remove(tpl.id)}
                  disabled={templatesCtrl.busy}
                  className="shrink-0 text-ink-400 hover:text-red-600"
                >
                  <Trash2 size={14} />
                </IconButton>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
