import { CircleAlert, Info } from 'lucide-react';
import type { PlanWarning } from '@printlayout/shared';

interface Props {
  warnings: PlanWarning[];
  extra?: { level: 'info' | 'warning'; message: string }[];
}

export function WarningsList({ warnings, extra = [] }: Props) {
  const items = [...extra, ...warnings];
  if (items.length === 0) return null;

  return (
    <ul className="space-y-1.5">
      {items.map((item, index) => (
        <li
          key={`${index}-${item.message}`}
          className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs leading-relaxed ${
            item.level === 'warning'
              ? 'border-amber-200 bg-amber-50 text-amber-900'
              : 'border-ink-200 bg-ink-50 text-ink-600'
          }`}
        >
          {item.level === 'warning' ? (
            <CircleAlert size={14} className="mt-0.5 shrink-0 text-amber-600" />
          ) : (
            <Info size={14} className="mt-0.5 shrink-0 text-ink-400" />
          )}
          <span>{item.message}</span>
        </li>
      ))}
    </ul>
  );
}
