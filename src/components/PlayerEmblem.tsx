import React from 'react';
import { AvatarSeed } from '../types/domino';
import { AVATAR_SEED_LABELS, getPlayerRankTier } from '../utils/championshipRanks';

interface PlayerAvatarEmblemProps {
  displayName: string;
  avatarSeed: AvatarSeed;
  points: number;
  size?: 'sm' | 'md' | 'lg';
}

export const PlayerAvatarEmblem: React.FC<PlayerAvatarEmblemProps> = ({
  displayName,
  avatarSeed,
  points,
  size = 'md',
}) => {
  const rank = getPlayerRankTier(points);
  const iconName = AVATAR_SEED_LABELS[avatarSeed]?.icon || 'casino';

  const dim =
    size === 'lg' ? 'w-20 h-20' : size === 'md' ? 'w-14 h-14' : 'w-11 h-11';
  const iconTextSize =
    size === 'lg' ? 'text-[30px]' : size === 'md' ? 'text-[22px]' : 'text-[18px]';

  const ringClass = (() => {
    switch (rank.tier) {
      case 1:
        return 'bg-light-surface-container-low border-2 border-light-outline-variant text-light-on-surface';
      case 2:
        return 'bg-[#FEF3C7] border-2 border-[#B45309] text-[#92400E]';
      case 3:
        return 'bg-[#FEE2E2] border-2 border-light-primary text-light-primary ring-2 ring-light-primary/25';
      case 4:
        return 'bg-light-tertiary-container border-2 border-light-secondary text-light-on-tertiary-container ring-2 ring-light-tertiary';
      case 5:
        return 'bg-gradient-to-br from-light-tertiary-container via-[#FEF08A] to-[#FCA5A5] border-2 border-light-primary text-light-secondary ring-2 ring-light-secondary';
      case 6:
        return 'bg-gradient-to-br from-[#FACC15] via-[#FEF08A] to-[#F59E0B] border-2 border-light-secondary text-light-secondary ring-4 ring-light-primary';
    }
  })();

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      title={`${displayName} · ${rank.title} (${points} pts)`}
    >
      {/* Top Crown Ornament for Tier 4+ */}
      {rank.tier >= 4 && (
        <svg
          viewBox="0 0 24 14"
          className={`absolute -top-2.5 left-1/2 -translate-x-1/2 z-10 ${
            size === 'lg' ? 'w-7 h-4' : 'w-5 h-3'
          } ${rank.tier >= 5 ? 'text-light-primary' : 'text-light-secondary'}`}
          aria-hidden="true"
        >
          <path
            d="M2 12L4 3L9 8L12 1L15 8L20 3L22 12H2Z"
            fill="currentColor"
            stroke="#111111"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
        </svg>
      )}

      {/* Laurel Wreath / Olive Sprigs for Tier 3, 5, 6 */}
      {(rank.tier === 3 || rank.tier >= 5) && (
        <svg
          viewBox="0 0 64 64"
          className={`absolute -inset-1.5 pointer-events-none ${
            rank.tier === 6
              ? 'text-light-primary'
              : rank.tier === 5
              ? 'text-[#B45309]'
              : 'text-success'
          }`}
          aria-hidden="true"
        >
          <path
            d="M12 40 C8 30, 10 20, 16 14 M12 40 C15 47, 22 52, 29 53"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d="M52 40 C56 30, 54 20, 48 14 M52 40 C49 47, 42 52, 35 53"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <circle cx="32" cy="54" r="2.5" fill="#FACC15" stroke="#111111" strokeWidth="1" />
        </svg>
      )}

      <div
        className={`${dim} ${ringClass} rounded-full flex items-center justify-center shadow-xs relative overflow-hidden`}
      >
        <span className={`material-symbols-outlined ${iconTextSize}`} aria-hidden="true">
          {iconName}
        </span>
      </div>

      {/* Tier Corner Pip */}
      {rank.tier >= 2 && (
        <span
          className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full border border-light-secondary flex items-center justify-center font-mono text-[10px] font-bold shadow-xs ${
            rank.tier >= 5
              ? 'bg-light-primary text-light-on-primary'
              : rank.tier >= 4
              ? 'bg-light-tertiary-container text-light-on-tertiary-container'
              : 'bg-light-surface-container-lowest text-light-on-surface'
          }`}
          aria-hidden="true"
        >
          {rank.tier}
        </span>
      )}
    </div>
  );
};

interface EmbellishedPlayerNameProps {
  displayName: string;
  points: number;
  showRankTitle?: boolean;
}

export const EmbellishedPlayerName: React.FC<EmbellishedPlayerNameProps> = ({
  displayName,
  points,
  showRankTitle = true,
}) => {
  const rank = getPlayerRankTier(points);

  const nameElement = (() => {
    switch (rank.tier) {
      case 1:
        return (
          <span className="font-title text-[16px] font-bold text-light-on-surface truncate">
            {displayName}
          </span>
        );
      case 2:
        return (
          <span className="font-headline text-[16px] font-bold text-[#92400E] inline-flex items-center gap-1 truncate">
            <span aria-hidden="true">✦</span>
            <span className="truncate">{displayName}</span>
          </span>
        );
      case 3:
        return (
          <span className="font-headline text-[16px] font-bold text-light-primary inline-flex items-center gap-1 truncate">
            <span aria-hidden="true">◆</span>
            <span className="truncate">{displayName}</span>
          </span>
        );
      case 4:
        return (
          <span className="font-headline text-[17px] font-extrabold text-light-on-surface border-b-2 border-light-tertiary-container inline-flex items-center gap-1 truncate">
            <span className="text-[#B45309]" aria-hidden="true">♛</span>
            <span className="truncate">{displayName}</span>
          </span>
        );
      case 5:
        return (
          <span className="font-headline text-[17px] font-extrabold text-light-primary bg-[#FEF9C3] border border-[#B45309] px-2 py-0.5 rounded-md inline-flex items-center gap-1 truncate">
            <span aria-hidden="true">★</span>
            <span className="truncate">{displayName}</span>
            <span aria-hidden="true">★</span>
          </span>
        );
      case 6:
        return (
          <span className="font-headline text-[17px] font-extrabold text-light-on-tertiary-container bg-light-tertiary-container border-2 border-light-secondary px-2.5 py-0.5 rounded-md inline-flex items-center gap-1.5 shadow-xs truncate">
            <span className="material-symbols-outlined text-[16px] text-light-primary" aria-hidden="true">
              workspace_premium
            </span>
            <span className="truncate">{displayName}</span>
          </span>
        );
    }
  })();

  return (
    <div className="flex flex-col min-w-0">
      <div className="flex items-center gap-1.5 min-w-0">{nameElement}</div>
      {showRankTitle && (
        <span className="font-label text-[12px] text-light-on-surface-variant truncate">
          {rank.title} · <span className="font-mono tabular-nums">{points} pts</span>
        </span>
      )}
    </div>
  );
};
