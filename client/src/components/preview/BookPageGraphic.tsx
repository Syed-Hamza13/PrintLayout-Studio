import type { CropFractions, PageRotation } from '@printlayout/shared';

interface Props {
  url: string | null;
  sourcePage: number | null;
  blank: boolean;
  rotation?: PageRotation;
  crop?: CropFractions;
  label?: string;
  showBadge?: boolean;
  className?: string;
}

/**
 * Renders one imposed PDF page (or blank sheet surface) at full crispness with rotation
 * and optional fill-crop framing.
 */
export function BookPageGraphic({
  url,
  sourcePage,
  blank,
  rotation = 0,
  crop,
  label,
  showBadge = false,
  className = '',
}: Props) {
  if (blank || sourcePage === null) {
    return (
      <div
        className={`relative flex h-full w-full items-center justify-center overflow-hidden bg-slate-50 text-slate-300 ${className}`}
      >
        <div className="flex flex-col items-center gap-1 select-none">
          <div className="h-6 w-6 rounded-full border border-dashed border-slate-300/80" />
          <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">Blank</span>
        </div>
      </div>
    );
  }

  const sideways = rotation === 90 || rotation === 270;

  return (
    <div className={`relative h-full w-full overflow-hidden bg-white ${className}`}>
      {url ? (
        <div
          className="flex h-full w-full items-center justify-center overflow-hidden"
          style={{
            transform: rotation !== 0 ? `rotate(${rotation}deg)` : undefined,
          }}
        >
          <img
            src={url}
            alt={`Page ${sourcePage}`}
            draggable={false}
            decoding="async"
            className="select-none object-contain"
            style={
              crop
                ? {
                    width: `${100 / Math.max(0.05, crop.w)}%`,
                    height: `${100 / Math.max(0.05, crop.h)}%`,
                    maxWidth: 'none',
                    maxHeight: 'none',
                    transform: `translate(${(0.5 - (crop.x + crop.w / 2)) * 100}%, ${(0.5 - (crop.y + crop.h / 2)) * 100}%)`,
                  }
                : sideways
                  ? { width: '100%', height: '100%', objectFit: 'contain' }
                  : { width: '100%', height: '100%', objectFit: 'contain' }
            }
          />
        </div>
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-slate-100 text-xs font-semibold text-slate-400">
          {label ?? `P${sourcePage}`}
        </div>
      )}

      {showBadge && (
        <span className="pointer-events-none absolute left-1.5 top-1.5 rounded bg-ink-900/85 px-1.5 py-0.5 text-[10px] font-semibold text-white shadow-xs">
          {label ?? `P${sourcePage}`}
        </span>
      )}
    </div>
  );
}
