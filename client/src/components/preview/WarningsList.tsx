import { ArrowUpRight, CircleAlert, Info } from 'lucide-react';
import type { PlanWarning } from '@printlayout/shared';
import { requestFocusSetting, resolveSettingTarget } from '../../utils/focus-setting';

export interface WarningNotice {
  level: 'info' | 'warning';
  message: string;
  field?: string;
}

interface Props {
  warnings: PlanWarning[];
  extra?: WarningNotice[];
  onAfterNavigate?: () => void;
}

export function WarningsList({ warnings, extra = [], onAfterNavigate }: Props) {
  const items: WarningNotice[] = [...extra, ...warnings];
  if (items.length === 0) return null;

  return (
    <ul className="space-y-1.5">
      {items.map((item, index) => {
        const target = resolveSettingTarget(item.message, item.field);
        const isWarn = item.level === 'warning';
        const baseClasses = `flex w-full items-start gap-2 rounded-lg border px-2.5 py-2 text-left text-xs leading-relaxed transition ${
          isWarn
            ? 'border-amber-200 bg-amber-50 text-amber-900'
            : 'border-ink-200 bg-ink-50 text-ink-600'
        }`;

        const content = (
          <>
            {isWarn ? (
              <CircleAlert size={14} className="mt-0.5 shrink-0 text-amber-600" />
            ) : (
              <Info size={14} className="mt-0.5 shrink-0 text-ink-400" />
            )}
            <span className="min-w-0 flex-1">{item.message}</span>
            {target && (
              <span
                className={`mt-0.5 inline-flex shrink-0 items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                  isWarn ? 'bg-amber-200/70 text-amber-950' : 'bg-white text-brand-700 ring-1 ring-ink-200'
                }`}
              >
                Locate
                <ArrowUpRight size={11} />
              </span>
            )}
          </>
        );

        return (
          <li key={`${index}-${item.message}`}>
            {target ? (
              <button
                type="button"
                onClick={() => {
                  requestFocusSetting(target);
                  onAfterNavigate?.();
                }}
                title="Click to jump straight to this setting"
                className={`${baseClasses} cursor-pointer ${
                  isWarn ? 'hover:border-amber-400 hover:bg-amber-100/70' : 'hover:border-brand-300 hover:bg-brand-50/50'
                }`}
              >
                {content}
              </button>
            ) : (
              <div className={baseClasses}>{content}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
