import { useEffect, useMemo, useState } from 'react';
import { FileText, Layers, LoaderCircle } from 'lucide-react';
import { formatSize, type DocumentInfo, type ImpositionPlan, type LayoutConfig, type SheetSide } from '@printlayout/shared';
import type { ThumbnailController } from '../../hooks/use-thumbnails';
import type { PlanResult } from '../../hooks/use-plan';
import type { GuideOptions } from '../../services/sheet-renderer';
import { Badge } from '../common/ui';
import { SheetCanvas } from './SheetCanvas';
import { SheetStrip } from './SheetStrip';
import { PreviewToolbar } from './PreviewToolbar';
import { WarningsList } from './WarningsList';

interface Props {
  plan: ImpositionPlan | null;
  config: LayoutConfig;
  document: DocumentInfo | null;
  thumbnails: ThumbnailController;
  planResult: PlanResult;
}

export function PreviewWorkspace({ plan, config, document, thumbnails, planResult }: Props) {
  const [sheetIndex, setSheetIndex] = useState(0);
  const [side, setSide] = useState<SheetSide>('front');
  const [zoom, setZoom] = useState(1);
  const [guides, setGuides] = useState<GuideOptions>({
    showMargins: true,
    showCells: true,
    showPageLabels: true,
  });

  const totalSheets = plan?.sheets.length ?? 0;
  const current = Math.min(sheetIndex, Math.max(0, totalSheets - 1));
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
        {thumbnails.status === 'loading' && (
          <span className="ml-auto inline-flex items-center gap-1.5 text-ink-500">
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
          guides={guides}
          zoom={zoom}
        />
        {(plan.warnings.length > 0 || thumbnails.error) && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 p-3">
            <div className="pointer-events-auto ml-auto max-w-md rounded-xl bg-white/95 p-2.5 shadow-sheet ring-1 ring-ink-200">
              <WarningsList
                warnings={plan.warnings}
                extra={thumbnails.error ? [{ level: 'warning', message: thumbnails.error }] : []}
              />
            </div>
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
