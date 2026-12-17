import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../../utils/cn';

interface Props {
  sectionId?: string;
  title: string;
  summary?: string;
  icon?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}

/** Native <details> keeps the collapsible sections keyboard and screen-reader friendly. */
export function SettingsSection({ sectionId, title, summary, icon, defaultOpen = false, children }: Props) {
  return (
    <details
      open={defaultOpen}
      data-setting-section={sectionId}
      className="group overflow-hidden rounded-xl border border-ink-200 bg-white shadow-sm transition-shadow"
    >
      <summary className="flex cursor-pointer list-none items-center gap-2.5 px-3.5 py-3 select-none [&::-webkit-details-marker]:hidden">
        {icon && <span className="text-brand-600">{icon}</span>}
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-ink-900">{title}</span>
          {summary && <span className="block truncate text-xs text-ink-500">{summary}</span>}
        </span>
        <ChevronDown size={16} className="shrink-0 text-ink-400 transition group-open:rotate-180" />
      </summary>
      <div className={cn('border-t border-ink-100 px-3.5 py-3.5')}>{children}</div>
    </details>
  );
}
