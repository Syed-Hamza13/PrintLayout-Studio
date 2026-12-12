import { useState } from 'react';
import { APP_NAME } from '@printlayout/shared';
import { cn } from '../../utils/cn';

interface Props {
  size?: 'sm' | 'lg';
  className?: string;
}

/**
 * Displays `/printlayout-studio-logo.png` from `client/public/` and falls back cleanly
 * to the built-in vector mark if the custom logo file has not been placed yet.
 */
export function AppLogo({ size = 'sm', className }: Props) {
  const [missing, setMissing] = useState(false);
  const boxSize = size === 'lg' ? 'h-11 w-11 rounded-xl' : 'h-8 w-8 rounded-lg';
  const iconSize = size === 'lg' ? 'h-5 w-5' : 'h-4 w-4';

  if (!missing) {
    return (
      <img
        src="/printlayout-studio-logo.png"
        alt={APP_NAME}
        onError={() => setMissing(true)}
        className={cn('shrink-0 object-contain', boxSize, className)}
      />
    );
  }

  return (
    <span className={cn('flex shrink-0 items-center justify-center bg-brand-600 text-white', boxSize, className)}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={iconSize} aria-hidden="true">
        <path d="M6 9V3h12v6" strokeLinecap="round" />
        <rect x="3" y="9" width="18" height="7" rx="2" />
        <path d="M7 16h10v5H7z" strokeLinejoin="round" />
      </svg>
    </span>
  );
}
