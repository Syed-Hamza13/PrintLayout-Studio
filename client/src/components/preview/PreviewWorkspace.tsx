import { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, BookOpen, CircleAlert, FileText, Layers, LoaderCircle, X } from 'lucide-react';
import { formatSize, type DocumentInfo, type ImpositionPlan, type LayoutConfig, type SheetSide } from '@printlayout/shared';
import type { ThumbnailController } from '../../hooks/use-thumbnails';
import type { HiResPageController } from '../../hooks/use-hires-pages';
import type { PlanResult } from '../../hooks/use-plan';
import type { GuideOptions } from '../../services/sheet-renderer';
import { Badge, Button, IconButton } from '../common/ui';
import { SheetCanvas } from './SheetCanvas';
import { SheetStrip } from './SheetStrip';
import { PreviewToolbar } from './PreviewToolbar';
import { WarningsList } from './WarningsList';

interface Props {
  plan: ImpositionPlan | null;
  config: LayoutConfig;
  document: DocumentInfo | null;
  thumbnails: ThumbnailController;
  hiRes?: HiResPageController;
  planResult: PlanResult;
  onSheetIndexChange?: (index: number) => void;
  onOpenBookPreview?: () => void;
}

export function PreviewWorkspace({
  plan,
  config,
  document,
  thumbnails,
  hiRes,
  planResult,
  onSheetIndexChange,
  onOpenBookPreview,
}: Props) {
  const [sheetIndex, setSheetIndex] = useState(0);
  const [side, setSide] = useState<SheetSide>('front');
  const [zoom, setZoom] = useState(1);
  const [noticesOpen, setNoticesOpen] = useState(false);
  const noticeRef = useRef<HTMLDivElement>(null);
  const [guides, setGuides] = useState<GuideOptions>({
    showMargins: true,
    showCells: true,
    showPageLabels: true,
  });

  const allNotices = useMemo(() => {
    const extra = thumbnails.error ? [{ level: 'warning' as const, message: thumbnails.error }] : [];
    return [...extra, ...(plan?.warnings ?? [])];
  }, [plan?.warnings, thumbnails.error]);

  const hasWarning = allNotices.some((item) => item.level === 'warning');

  useEffect(() => {
    if (!noticesOpen) return;
    const onOutside = (event: MouseEvent) => {
      if (noticeRef.current && !noticeRef.current.contains(event.target as Node)) {
        setNoticesOpen(false);
      }
    };
    window.addEventListener('mousedown', onOutside);
    return () => window.removeEventListener('mousedown', onOutside);
  }, [noticesOpen]);

  useEffect(() => {
    if (allNotices.length === 0) setNoticesOpen(false);
  }, [allNotices.length]);

  const totalSheets = plan?.sheets.length ?? 0;
  const current = Math.min(sheetIndex, Math.max(0, totalSheets - 1));

  useEffect(() => {
    onSheetIndexChange?.(current);
  }, [current, onSheetIndexChange]);
  const sheet = plan?.sheets[current];
  const hasBack = Boolean(sheet?.back);

  useEffect(() => {
    if (!hasBack && side === 'back') setSide('front');
  }, [hasBack, side]);

  const activeSide = useMemo(() => {
    if (!sheet) return null;
    return side === 'back' && sheet.back ? sheet.back : sheet.front;
  }, [sheet, side]);

  const signatureTotal = useMemo(() => {
    if (!plan) return 1;
    return new Set(plan.sheets.map((entry) => entry.signature)).size;
  }, [plan]);

  const patchGuides = (partial: Partial<GuideOptions>) => setGuides((prev) => ({ ...prev, ...partial }));

  if (!plan || !activeSide) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 bg-ink-100/70 p-8 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-brand-600 shadow-sm">
          <Layers size={22} />
        </span>
        <h2 className="text-base font-semibold text-ink-900">
          {planResult.error ? 'The layout cannot be calculated yet' : 'The sheet preview appears here'}
        </h2>
        <p className="max-w-md text-sm text-ink-500">
          {planResult.error ??
            'Upload a PDF on the left, then every change you make to the layout is redrawn on the physical sheet straight away — front and back.'}
        </p>
        {planResult.error && <WarningsList warnings={[]} extra={[{ level: 'warning', message: planResult.error }]} />}
      </div>
    );
  }

  const signatureOfCurrent = signatureTotal > 1 ? sheet?.signature : undefined;

  return (
    <div className="flex h-full min-h-0 flex-col bg-ink-100/70">
      <div className="flex flex-wrap items-center gap-2 border-b border-ink-200 bg-white px-3 py-2 text-xs text-ink-600">
        <span className="inline-flex items-center gap-1.5 font-semibold text-ink-900">
          <FileText size={14} className="text-brand-600" />
          {document?.fileName ?? 'Document'}
        </span>
        <Badge>{plan.sheets.length} sheet(s)</Badge>
        <Badge>{plan.sides.length} printed face(s)</Badge>
        <Badge>
          {plan.grid.columns} × {plan.grid.rows} grid
        </Badge>
        <Badge>{formatSize(plan.sheetSize.width, plan.sheetSize.height, config.unit)}</Badge>
        {plan.blankPageCount > 0 && <Badge tone="warn">{plan.blankPageCount} blank</Badge>}
        {side === 'back' && <Badge tone="info">Back side</Badge>}
        {config.mode === 'booklet' && onOpenBookPreview && (
          <Button
            size="sm"
            variant="primary"
            onClick={onOpenBookPreview}
            className="ml-auto"
            title="Watch the 3D sheet fold animation and flip through pages like a real book"
          >
            <BookOpen size={14} />
            3D Fold &amp; Flip Preview
          </Button>
        )}
        {thumbnails.status === 'loading' && (
          <span className={`${config.mode === 'booklet' && onOpenBookPreview ? '' : 'ml-auto '}inline-flex items-center gap-1.5 text-ink-500`}>
            <LoaderCircle size={13} className="animate-spin" />
            Preview images {thumbnails.progress.done}/{thumbnails.progress.total}
          </span>
        )}
      </div>

      <PreviewToolbar
        sheetNumber={current + 1}
        sheetTotal={totalSheets}
        side={side}
        hasBack={hasBack}
        signature={signatureOfCurrent}
        signatureTotal={signatureOfCurrent ? signatureTotal : undefined}
        zoom={zoom}
        guides={guides}
        onSheet={(index) => setSheetIndex(Math.min(Math.max(0, index), totalSheets - 1))}
        onSide={setSide}
        onZoom={setZoom}
        onGuides={patchGuides}
      />

      <div className="relative min-h-0 flex-1">
        <SheetCanvas
          plan={plan}
          side={activeSide}
          config={config}
          thumbs={thumbnails.thumbs}
          getHiResCanvas={hiRes?.getCanvas}
          guides={guides}
          zoom={zoom}
        />
        {allNotices.length > 0 && (
          <div ref={noticeRef} className="pointer-events-none absolute bottom-3 right-3 z-20 flex flex-col items-end gap-2">
            {noticesOpen && (
              <div className="pointer-events-auto w-[min(360px,85vw)] rounded-xl bg-white/95 p-3 shadow-sheet ring-1 ring-ink-200 backdrop-blur-sm">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink-800">
                    Layout notices ({allNotices.length})
                  </span>
                  <IconButton label="Close notices" onClick={() => setNoticesOpen(false)}>
                    <X size={14} />
                  </IconButton>
                </div>
                <WarningsList
                  warnings={plan.warnings}
                  extra={thumbnails.error ? [{ level: 'warning', message: thumbnails.error }] : []}
                  onAfterNavigate={() => setNoticesOpen(false)}
                />
              </div>
            )}

            <button
              type="button"
              onClick={() => setNoticesOpen((open) => !open)}
              aria-label={`Show ${allNotices.length} layout notice(s)`}
              aria-expanded={noticesOpen}
              title="Click to view layout & printing notices"
              className={`pointer-events-auto relative flex h-10 w-10 items-center justify-center rounded-full border shadow-md transition hover:scale-105 ${
                hasWarning
                  ? 'border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100'
                  : 'border-brand-200 bg-white text-brand-700 hover:bg-brand-50'
              } ${noticesOpen ? '' : 'animate-gentle-wiggle'}`}
            >
              {!noticesOpen && (
                <span
                  className={`absolute inset-0 rounded-full opacity-35 animate-ping ${
                    hasWarning ? 'bg-amber-400' : 'bg-brand-400'
                  }`}
                  style={{ animationDuration: '2.8s' }}
                />
              )}
              {hasWarning ? <CircleAlert size={18} /> : <Bell size={18} />}
              <span
                className={`absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-bold text-white shadow-xs ${
                  hasWarning ? 'bg-amber-600' : 'bg-brand-600'
                }`}
              >
                {allNotices.length}
              </span>
            </button>
          </div>
        )}
      </div>

      <SheetStrip
        plan={plan}
        config={config}
        thumbs={thumbnails.thumbs}
        currentSheet={current}
        onSelect={setSheetIndex}
      />
    </div>
  );
}
