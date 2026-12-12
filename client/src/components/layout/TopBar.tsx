import { Info, Menu, RotateCcw } from 'lucide-react';
import { APP_NAME } from '@printlayout/shared';
import { AppLogo } from '../common/AppLogo';
import { Button, IconButton } from '../common/ui';

interface Props {
  documentLabel: string | null;
  layoutLabel: string | null;
  onReset: () => void;
  onAbout: () => void;
  onOpenSettings: () => void;
}

export function TopBar({ documentLabel, layoutLabel, onReset, onAbout, onOpenSettings }: Props) {
  return (
    <header className="flex items-center gap-3 border-b border-ink-200 bg-white px-3 py-2.5 lg:px-5">
      <IconButton label="Open settings" onClick={onOpenSettings} className="lg:hidden">
        <Menu size={18} />
      </IconButton>

      <div className="flex min-w-0 items-center gap-2.5">
        <AppLogo size="sm" />
        <div className="min-w-0">
          <h1 className="flex items-center gap-1.5 text-sm font-semibold leading-tight text-ink-900">
            {APP_NAME}
          </h1>
          <p className="truncate text-[11px] leading-tight text-ink-500">
            {documentLabel ?? 'Local PDF N-up and booklet imposition'}
          </p>
        </div>
      </div>

      <div className="ml-auto flex items-center gap-1.5">
        <Button size="sm" onClick={onReset} disabled={!layoutLabel}>
          <RotateCcw size={13} />
          Reset settings
        </Button>
        <span
          className="flex items-center rounded-lg border border-ink-200 px-1 py-0.5"
          title={`About ${APP_NAME} — open source, MIT licensed`}
        >
          <IconButton label={`About ${APP_NAME}`} onClick={onAbout}>
            <Info size={17} />
          </IconButton>
        </span>
      </div>
    </header>
  );
}
