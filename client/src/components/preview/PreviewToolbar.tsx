import { ArrowLeft, ArrowRight, ChevronsLeft, ChevronsRight, Eye, Grid3x3, Maximize, Tag, ZoomIn, ZoomOut } from 'lucide-react';
import { Badge, IconButton, Segmented } from '../common/ui';
import type { SheetSide } from '@printlayout/shared';

interface Props {
  sheetNumber: number;
  sheetTotal: number;
  side: SheetSide;
  hasBack: boolean;
  signature?: number;
  signatureTotal?: number;
  zoom: number;
  guides: { showMargins: boolean; showCells: boolean; showPageLabels: boolean };
  onSheet: (index: number) => void;
  onSide: (side: SheetSide) => void;
  onZoom: (zoom: number) => void;
  onGuides: (partial: Partial<Props['guides']>) => void;
}

const ZOOM_MIN = 0.35;
const ZOOM_MAX = 4;

export function PreviewToolbar({
  sheetNumber,
  sheetTotal,
  side,
  hasBack,
  signature,
  signatureTotal,
  zoom,
  guides,
  onSheet,
  onSide,
  onZoom,
  onGuides,
}: Props) {
  const clamp = (value: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(value * 100) / 100));

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-ink-200 bg-white px-3 py-2">
      <div className="flex items-center gap-0.5">
        <IconButton label="First sheet" onClick={() => onSheet(0)} disabled={sheetNumber === 1}>
          <ChevronsLeft size={16} />
        </IconButton>
        <IconButton label="Previous sheet" onClick={() => onSheet(sheetNumber - 2)} disabled={sheetNumber === 1}>
          <ArrowLeft size={16} />
        </IconButton>
        <input
          type="number"
          className="input-base w-16 text-center"
          value={sheetNumber}
          min={1}
          max={Math.max(1, sheetTotal)}
          aria-label="Sheet number"
          onChange={(event) => onSheet(clampSheet(event.target.valueAsNumber, sheetTotal) - 1)}
        />
        <span className="px-1 text-xs text-ink-500">of {Math.max(1, sheetTotal)}</span>
        <IconButton label="Next sheet" onClick={() => onSheet(sheetNumber)} disabled={sheetNumber === sheetTotal}>
          <ArrowRight size={16} />
        </IconButton>
        <IconButton label="Last sheet" onClick={() => onSheet(sheetTotal - 1)} disabled={sheetNumber === sheetTotal}>
          <ChevronsRight size={16} />
        </IconButton>
      </div>

      {hasBack && (
        <Segmented<SheetSide>
          value={side}
          onChange={onSide}
          options={[
            { value: 'front', label: 'Front' },
            { value: 'back', label: 'Back' },
          ]}
          className="w-40"
        />
      )}

      {signature && signatureTotal && signatureTotal > 1 && (
        <Badge tone="info">
          Signature {signature} / {signatureTotal}
        </Badge>
      )}

      <div className="ml-auto flex items-center gap-2">
        <div className="flex items-center gap-0.5 rounded-lg border border-ink-200 px-1 py-0.5">
          <IconButton label="Zoom out" onClick={() => onZoom(clamp(zoom / 1.2))}>
            <ZoomOut size={15} />
          </IconButton>
          <span className="w-12 text-center text-xs font-semibold text-ink-700">{Math.round(zoom * 100)}%</span>
          <IconButton label="Zoom in" onClick={() => onZoom(clamp(zoom * 1.2))}>
            <ZoomIn size={15} />
          </IconButton>
          <IconButton label="Fit sheet to screen" onClick={() => onZoom(1)}>
            <Maximize size={15} />
          </IconButton>
        </div>

        <div className="flex items-center gap-0.5 rounded-lg border border-ink-200 px-1 py-0.5">
          <GuideToggle
            active={guides.showMargins}
            label="Show margins"
            onClick={() => onGuides({ showMargins: !guides.showMargins })}
          >
            <Eye size={15} />
          </GuideToggle>
          <GuideToggle
            active={guides.showCells}
            label="Show cell grid"
            onClick={() => onGuides({ showCells: !guides.showCells })}
          >
            <Grid3x3 size={15} />
          </GuideToggle>
          <GuideToggle
            active={guides.showPageLabels}
            label="Show page labels"
            onClick={() => onGuides({ showPageLabels: !guides.showPageLabels })}
          >
            <Tag size={15} />
          </GuideToggle>
        </div>
      </div>
    </div>
  );
}

function GuideToggle({
  active,
  label,
  onClick,
  children,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <IconButton
      label={label}
      onClick={onClick}
      aria-pressed={active}
      className={active ? 'bg-brand-50 text-brand-700' : 'text-ink-400'}
    >
      {children}
    </IconButton>
  );
}

function clampSheet(value: number, total: number): number {
  if (Number.isNaN(value)) return 1;
  return Math.min(Math.max(1, Math.round(value)), Math.max(1, total));
}
