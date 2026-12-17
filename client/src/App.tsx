import { useCallback, useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type { LayoutTemplate } from '@printlayout/shared';
import { useConfig } from './hooks/use-config';
import { useDocument } from './hooks/use-document';
import { useHiResPages } from './hooks/use-hires-pages';
import { usePlan } from './hooks/use-plan';
import { useTemplates } from './hooks/use-templates';
import { useThumbnails } from './hooks/use-thumbnails';
import { TopBar } from './components/layout/TopBar';
import { UploadDropzone } from './components/upload/UploadDropzone';
import { DocumentCard } from './components/document/DocumentCard';
import { SettingsSidebar, describeConfig } from './components/settings/SettingsSidebar';
import { PreviewWorkspace } from './components/preview/PreviewWorkspace';
import { BookletPreviewModal } from './components/preview/BookletPreviewModal';
import { ExportPanel } from './components/export/ExportPanel';
import { AboutDialog } from './components/about/AboutDialog';
import { WarningsList } from './components/preview/WarningsList';
import { Button, IconButton, Panel } from './components/common/ui';
import { applySettingFocus, subscribeFocusSetting } from './utils/focus-setting';

export default function App() {
  const controls = useConfig();
  const docs = useDocument();
  const templatesCtrl = useTemplates();
  const info = docs.document?.info ?? null;
  const thumbnails = useThumbnails(docs.document?.file ?? null);
  const planResult = usePlan(info, controls.config);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [bookPreviewOpen, setBookPreviewOpen] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const [visibleSheetIndex, setVisibleSheetIndex] = useState(0);
  const [modalPriorityPages, setModalPriorityPages] = useState<number[]>([]);
  const [modalAnimating, setModalAnimating] = useState(false);

  const sheetPriorityPages = useMemo(() => {
    const plan = planResult.plan;
    if (!plan || plan.sheets.length === 0) return [];
    const wanted: number[] = [];
    const currentIdx = Math.min(visibleSheetIndex, plan.sheets.length - 1);
    const orderedIndexes = [currentIdx, currentIdx + 1, currentIdx - 1].filter(
      (idx, pos, arr) => idx >= 0 && idx < plan.sheets.length && arr.indexOf(idx) === pos,
    );
    for (const idx of orderedIndexes) {
      const sheet = plan.sheets[idx];
      if (!sheet) continue;
      for (const p of sheet.front.pages) if (p.sourcePage) wanted.push(p.sourcePage);
      for (const p of sheet.back?.pages ?? []) if (p.sourcePage) wanted.push(p.sourcePage);
    }
    return wanted;
  }, [planResult.plan, visibleSheetIndex]);

  const hiRes = useHiResPages({
    file: docs.document?.file ?? null,
    priorityPages: bookPreviewOpen && modalPriorityPages.length > 0 ? modalPriorityPages : sheetPriorityPages,
    enabled: Boolean(docs.document?.file && planResult.plan),
    encodeUrls: controls.config.mode === 'booklet' || bookPreviewOpen,
    paused: bookPreviewOpen ? modalAnimating : false,
    fallbackThumbs: thumbnails.thumbs,
  });

  const { config } = controls;
  const layoutLabel = planResult.plan ? describeConfig(config) : null;

  useEffect(() => {
    if (info && !docs.uploading) setReplacing(false);
  }, [docs.uploading, info]);

  useEffect(() => {
    return subscribeFocusSetting((target) => {
      if (window.innerWidth < 1024) setSettingsOpen(true);
      applySettingFocus(target);
    });
  }, []);

  const previewNote = useMemo(() => {
    if (thumbnails.status === 'loading') {
      return `Drawing preview images ${thumbnails.progress.done}/${thumbnails.progress.total}…`;
    }
    if (thumbnails.status === 'error') return 'Preview images unavailable — the export still works.';
    return `${info?.pageCount ?? 0} page(s) ready to arrange`;
  }, [info?.pageCount, thumbnails.progress, thumbnails.status]);

  const reset = useCallback(() => {
    controls.reset();
    templatesCtrl.setActiveTemplateId(null);
    setSettingsOpen(false);
  }, [controls, templatesCtrl]);

  const applyTemplate = useCallback(
    (template: LayoutTemplate) => {
      controls.replace(template.config);
      templatesCtrl.setActiveTemplateId(template.id);
    },
    [controls, templatesCtrl],
  );

  const uploader = (
    <UploadDropzone
      onFile={docs.upload}
      onRejected={docs.notify}
      busy={docs.uploading}
      maxUploadMb={docs.maxUploadMb}
    />
  );

  const settings = (
    <SettingsSidebar
      controls={controls}
      templatesCtrl={templatesCtrl}
      onApplyTemplate={applyTemplate}
      plan={planResult.plan}
      pageCount={info?.pageCount ?? 0}
    />
  );

  const exportSection =
    planResult.plan && info ? (
      <ExportPanel
        documentId={info.documentId}
        sourceFileName={info.fileName}
        config={config}
        plan={planResult.plan}
        onOpenBookPreview={() => setBookPreviewOpen(true)}
        templatesCtrl={templatesCtrl}
        onApplyTemplate={applyTemplate}
      />
    ) : (
      <Panel title="Export" description="The print-ready PDF is generated once a layout has been calculated.">
        <p className="text-xs text-ink-500">No document loaded yet.</p>
      </Panel>
    );

  return (
    <div className="flex h-full flex-col bg-ink-50">
      <TopBar
        documentLabel={info?.fileName ?? null}
        layoutLabel={layoutLabel}
        onReset={reset}
        onAbout={() => setAboutOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <div className="grid min-h-0 flex-1 grid-cols-1 xl:grid-cols-[340px_minmax(0,1fr)_330px]">
        <aside className="scroll-thin hidden min-h-0 flex-col gap-2.5 overflow-y-auto border-r border-ink-200 bg-ink-50 p-3 lg:flex">
          {info && !replacing ? (
            <DocumentCard info={info} previewNote={previewNote} onRemove={docs.remove} onReplace={() => setReplacing(true)} />
          ) : (
            uploader
          )}
          {docs.error && <WarningsList warnings={[]} extra={[{ level: 'warning', message: docs.error }]} />}
          {settings}
        </aside>

        {/* Below xl the grid stacks, so the preview needs a definite height or the canvas
            measures zero and draws nothing. */}
        <main className="h-[72vh] min-h-[420px] xl:h-auto xl:min-h-0">
          {info && planResult.plan ? (
            <PreviewWorkspace
              plan={planResult.plan}
              config={config}
              document={info}
              thumbnails={thumbnails}
              hiRes={hiRes}
              planResult={planResult}
              onSheetIndexChange={setVisibleSheetIndex}
              onOpenBookPreview={() => setBookPreviewOpen(true)}
            />
          ) : (
            <div className="flex h-full min-h-[380px] flex-col items-center justify-center gap-4 p-6">
              <div className="w-full max-w-xl lg:hidden">{uploader}</div>
              <p className="max-w-md text-center text-sm text-ink-500">
                Upload a PDF to begin. Everything is arranged on this machine: the preview is produced by the same
                layout engine that writes the final PDF, so what you see is what comes out of the printer.
              </p>
            </div>
          )}
        </main>

        <aside className="scroll-thin hidden min-h-0 flex-col gap-2.5 overflow-y-auto border-l border-ink-200 bg-ink-50 p-3 xl:flex">
          {exportSection}
        </aside>

        {!info && docs.error && (
          <div className="bg-ink-50 px-3 pb-3 lg:hidden">
            <WarningsList warnings={[]} extra={[{ level: 'warning', message: docs.error }]} />
          </div>
        )}

        <div className="bg-ink-50 p-3 xl:hidden">{exportSection}</div>
      </div>

      {settingsOpen && (
        <div className="fixed inset-0 z-40 flex bg-ink-950/40 lg:hidden" onMouseDown={() => setSettingsOpen(false)}>
          <div
            className="scroll-thin h-full w-[min(420px,92vw)] overflow-y-auto bg-ink-50 p-3"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink-900">Print settings</h2>
              <div className="flex items-center gap-1">
                <Button size="sm" onClick={reset}>
                  Reset
                </Button>
                <IconButton label="Close settings" onClick={() => setSettingsOpen(false)}>
                  <X size={16} />
                </IconButton>
              </div>
            </div>
            {!info && <div className="mb-2.5">{uploader}</div>}
            {docs.error && (
              <div className="mb-2.5">
                <WarningsList warnings={[]} extra={[{ level: 'warning', message: docs.error }]} />
              </div>
            )}
            {settings}
          </div>
        </div>
      )}

      <AboutDialog open={aboutOpen} onClose={() => setAboutOpen(false)} />
      {info && planResult.plan && config.mode === 'booklet' && (
        <BookletPreviewModal
          open={bookPreviewOpen}
          onClose={() => setBookPreviewOpen(false)}
          plan={planResult.plan}
          config={config}
          hiRes={hiRes}
          onPriorityPagesChange={setModalPriorityPages}
          onAnimatingChange={setModalAnimating}
        />
      )}
    </div>
  );
}
