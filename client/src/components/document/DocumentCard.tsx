import { FileCheck2, Replace, Trash2 } from 'lucide-react';
import { describeOrientation, formatFileSize, formatSize } from '@printlayout/shared';
import type { DocumentInfo } from '@printlayout/shared';
import { Badge, Button, Panel } from '../common/ui';

interface Props {
  info: DocumentInfo;
  onRemove: () => void;
  onReplace: () => void;
  previewNote?: string;
}

export function DocumentCard({ info, onRemove, onReplace, previewNote }: Props) {
  const sizes = new Map<string, number>();
  let rotatedPages = 0;
  for (const page of info.pages) {
    const key = formatSize(page.width, page.height, 'mm');
    sizes.set(key, (sizes.get(key) ?? 0) + 1);
    if (page.rotation % 360 !== 0) rotatedPages += 1;
  }
  const unique = [...sizes.entries()].sort((a, b) => b[1] - a[1]);
  const first = info.pages[0];

  return (
    <Panel
      title="Document"
      icon={<FileCheck2 size={16} />}
      actions={
        <div className="flex gap-1">
          <Button size="sm" onClick={onReplace} title="Choose another PDF">
            <Replace size={13} />
            Replace
          </Button>
          <Button size="sm" variant="danger" onClick={onRemove}>
            <Trash2 size={13} />
            Remove
          </Button>
        </div>
      }
    >
      <p className="truncate text-sm font-semibold text-ink-900" title={info.fileName}>
        {info.fileName}
      </p>
      <p className="mt-0.5 text-xs text-ink-500">{previewNote ?? 'Preview images ready.'}</p>

      <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
        <Stat label="Pages" value={String(info.pageCount)} />
        <Stat label="File size" value={formatFileSize(info.sizeBytes)} />
        <Stat label="Page size" value={unique.length === 1 ? unique[0][0] : `${unique.length} different sizes`} />
        <Stat
          label="Orientation"
          value={first ? describeOrientation({ width: first.width, height: first.height }) : 'unknown'}
        />
      </dl>

      {unique.length > 1 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {unique.slice(0, 4).map(([size, count]) => (
            <Badge key={size}>
              {size} × {count}
            </Badge>
          ))}
          {unique.length > 4 && <Badge>+{unique.length - 4} more</Badge>}
        </div>
      )}

      {rotatedPages > 0 && (
        <p className="mt-2.5 rounded-lg bg-amber-50 px-2.5 py-2 text-xs text-amber-900">
          {rotatedPages} page(s) carry a rotation flag in the PDF. The preview and the export both honour it, and
          rotated pages are outlined in amber in the sheet preview.
        </p>
      )}
    </Panel>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-ink-50 px-2.5 py-2">
      <dt className="text-[10px] font-semibold uppercase tracking-wide text-ink-400">{label}</dt>
      <dd className="mt-0.5 font-semibold capitalize text-ink-900">{value}</dd>
    </div>
  );
}
