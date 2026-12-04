import React from 'react';

interface HeaderBarProps {
  title: string;
  subtitle: string;
  showBack?: boolean;
  onBack?: () => void;
  backLabel?: string;
  soundEnabled: boolean;
  onToggleSound: () => void;
  rightExtra?: React.ReactNode;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  title,
  subtitle,
  showBack = false,
  onBack,
  backLabel = 'Volver al lobby',
  soundEnabled,
  onToggleSound,
  rightExtra,
}) => {
  return (
    <header className="sticky top-0 z-20 bg-light-surface-container-lowest border-b border-light-outline-variant px-4 py-3 flex items-center justify-between gap-2">
      <div className="flex items-center gap-2 min-w-0">
        {showBack && onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label={backLabel}
            className="inline-flex items-center justify-center w-10 h-10 shrink-0 rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface transition-colors duration-100 ease-out hover:bg-light-surface-container-high active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              arrow_back
            </span>
          </button>
        )}
        <div className="flex flex-col min-w-0">
          <span className="font-headline text-[18px] leading-[22px] font-bold text-light-on-surface truncate">
            {title}
          </span>
          <span className="font-mono text-[14px] leading-[20px] font-semibold text-light-primary tabular-nums tracking-[0.3px] truncate">
            {subtitle}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {rightExtra}
        <button
          id="btn-sound"
          type="button"
          onClick={onToggleSound}
          aria-label="Alternar sonido"
          aria-pressed={soundEnabled}
          className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface transition-colors duration-100 ease-out hover:bg-light-surface-container-high active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary cursor-pointer"
        >
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            {soundEnabled ? 'volume_up' : 'volume_off'}
          </span>
        </button>
      </div>
    </header>
  );
};
