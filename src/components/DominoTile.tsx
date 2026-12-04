import React from 'react';

interface PipGridProps {
  value: number;
  size: 'xs' | 'sm' | 'md' | 'lg';
  colorClass?: string;
}

const PIP_POSITIONS: Record<number, Array<[number, number]>> = {
  0: [],
  1: [[18, 18]],
  2: [
    [9, 9],
    [27, 27],
  ],
  3: [
    [9, 9],
    [18, 18],
    [27, 27],
  ],
  4: [
    [9, 9],
    [27, 9],
    [9, 27],
    [27, 27],
  ],
  5: [
    [9, 9],
    [27, 9],
    [18, 18],
    [9, 27],
    [27, 27],
  ],
  6: [
    [9, 7],
    [27, 7],
    [9, 18],
    [27, 18],
    [9, 29],
    [27, 29],
  ],
};

function PipFace({ value, size, colorClass }: PipGridProps) {
  const pips = PIP_POSITIONS[value] || [];
  const svgSize = size === 'lg' ? 36 : size === 'md' ? 30 : size === 'sm' ? 22 : 16;
  const radius = value === 1 ? 4.4 : 3.2;

  const resolvedColor =
    colorClass ||
    (value === 6
      ? 'text-light-primary'
      : value === 0
      ? 'text-transparent'
      : 'text-light-secondary');

  return (
    <svg
      width={svgSize}
      height={svgSize}
      viewBox="0 0 36 36"
      className={`shrink-0 ${resolvedColor}`}
      aria-hidden="true"
    >
      {pips.map(([cx, cy], idx) => (
        <circle key={idx} cx={cx} cy={cy} r={radius} fill="currentColor" />
      ))}
    </svg>
  );
}

export interface DominoTileProps {
  left: number;
  right: number;
  orientation?: 'vertical' | 'horizontal';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  faceDown?: boolean;
  allCrimsonPips?: boolean;
  playable?: boolean;
  selected?: boolean;
  dimmed?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
  className?: string;
}

export const DominoTile: React.FC<DominoTileProps> = ({
  left,
  right,
  orientation = 'vertical',
  size = 'md',
  faceDown = false,
  allCrimsonPips = false,
  playable = false,
  selected = false,
  dimmed = false,
  onClick,
  ariaLabel,
  className = '',
}) => {
  const isVertical = orientation === 'vertical';

  const dimensions = (() => {
    if (isVertical) {
      switch (size) {
        case 'xs':
          return 'w-6 h-11 py-0.5 rounded-sm';
        case 'sm':
          return 'w-8 h-14 py-1 rounded';
        case 'md':
          return 'w-11 h-20 py-1.5 rounded-md';
        case 'lg':
          return 'w-14 h-24 py-1.5 rounded-md';
      }
    } else {
      switch (size) {
        case 'xs':
          return 'h-6 w-11 px-0.5 rounded-sm';
        case 'sm':
          return 'h-8 w-14 px-1 rounded';
        case 'md':
          return 'h-11 w-20 px-1.5 rounded-md';
        case 'lg':
          return 'h-14 w-24 px-1.5 rounded-md';
      }
    }
  })();

  const pipColor = allCrimsonPips ? 'text-light-primary' : undefined;

  if (faceDown) {
    return (
      <div
        aria-label={ariaLabel || 'Ficha oculta'}
        className={`${dimensions} shrink-0 bg-light-secondary border-2 border-light-secondary rounded-md flex items-center justify-center shadow-xs select-none ${className}`}
      >
        <span className="w-2 h-2 rounded-full bg-light-tertiary-container" />
      </div>
    );
  }

  const interactiveClasses = onClick
    ? playable
      ? selected
        ? 'cursor-pointer border-light-primary ring-2 ring-light-tertiary-container -translate-y-1.5 shadow-md'
        : 'cursor-pointer hover:-translate-y-1 hover:border-light-primary active:translate-y-0 shadow-sm'
      : dimmed
      ? 'opacity-50 cursor-not-allowed'
      : 'cursor-default'
    : '';

  const baseBorder = selected
    ? 'border-2 border-b-4 border-light-primary'
    : playable
    ? 'border-2 border-b-4 border-light-primary'
    : 'border-2 border-b-4 border-light-secondary';

  const innerContent = (
    <>
      <PipFace value={left} size={size} colorClass={pipColor} />
      {isVertical ? (
        <div className="relative flex items-center justify-center w-full px-1.5 h-2 shrink-0">
          <span className="h-0.5 w-full bg-light-secondary" />
          <span
            className={`absolute rounded-full bg-light-tertiary-container border border-light-secondary ${
              size === 'xs' ? 'w-1.5 h-1.5' : size === 'sm' ? 'w-2 h-2' : 'w-2.5 h-2.5'
            }`}
          />
        </div>
      ) : (
        <div className="relative flex items-center justify-center h-full py-1.5 w-2 shrink-0">
          <span className="w-0.5 h-full bg-light-secondary" />
          <span
            className={`absolute rounded-full bg-light-tertiary-container border border-light-secondary ${
              size === 'xs' ? 'w-1.5 h-1.5' : size === 'sm' ? 'w-2 h-2' : 'w-2.5 h-2.5'
            }`}
          />
        </div>
      )}
      <PipFace value={right} size={size} colorClass={pipColor} />
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={!playable}
        aria-label={ariaLabel || `Ficha ${left} con ${right}`}
        aria-pressed={selected}
        className={`${dimensions} ${baseBorder} ${interactiveClasses} shrink-0 bg-light-surface-container-lowest flex ${
          isVertical ? 'flex-col' : 'flex-row'
        } items-center justify-between transition-transform duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary select-none ${className}`}
      >
        {innerContent}
      </button>
    );
  }

  return (
    <div
      aria-label={ariaLabel || `Ficha ${left}-${right}`}
      className={`${dimensions} ${baseBorder} shrink-0 bg-light-surface-container-lowest flex ${
        isVertical ? 'flex-col' : 'flex-row'
      } items-center justify-between shadow-sm select-none ${className}`}
    >
      {innerContent}
    </div>
  );
};
