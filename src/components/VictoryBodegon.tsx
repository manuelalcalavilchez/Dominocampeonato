import React, { useState } from 'react';

interface VictoryBodegonProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const BODEGON_SRC = '/src/assets/images/bodegon_victoria_jamon_1796382964744.jpg';

export const VictoryBodegon: React.FC<VictoryBodegonProps> = ({
  size = 'md',
  className = '',
}) => {
  const [failed, setFailed] = useState(false);

  const sizeClasses =
    size === 'lg'
      ? 'w-24 h-24 sm:w-28 sm:h-28'
      : size === 'md'
      ? 'w-20 h-20 sm:w-24 sm:h-24'
      : 'w-16 h-16';

  return (
    <div
      className={`${sizeClasses} shrink-0 rounded-xl border-2 border-b-4 border-light-secondary bg-light-surface-container-lowest overflow-hidden shadow-sm flex items-center justify-center ${className}`}
      aria-label="Símbolo de victoria: bodegón de jamón, quesos y aceite de oliva"
    >
      {!failed ? (
        <img
          src={BODEGON_SRC}
          alt="Bodegón de jamón ibérico, quesos y aceite de oliva"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <div className="w-full h-full bg-light-secondary-container flex flex-col items-center justify-center p-1.5 text-center">
          <span
            className="material-symbols-outlined text-[28px] text-light-primary"
            aria-hidden="true"
          >
            tapas
          </span>
          <span className="font-label text-[10px] leading-tight font-bold text-light-on-secondary-container">
            Jamón y Queso
          </span>
        </div>
      )}
    </div>
  );
};
