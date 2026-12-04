import { AvatarSeed } from '../types/domino';

export interface RankTierInfo {
  tier: 1 | 2 | 3 | 4 | 5 | 6;
  title: string;
  minPoints: number;
  nextPoints: number | null;
  frameDescription: string;
}

export const RANK_TIERS: RankTierInfo[] = [
  {
    tier: 1,
    title: 'Aprendiz de Mesa',
    minPoints: 0,
    nextPoints: 10,
    frameDescription: 'Marco sencillo de partida',
  },
  {
    tier: 2,
    title: 'Jugador de Casino',
    minPoints: 10,
    nextPoints: 30,
    frameDescription: 'Aro de bronce y emblema de casino',
  },
  {
    tier: 3,
    title: 'Maestro de Pinta',
    minPoints: 30,
    nextPoints: 60,
    frameDescription: 'Doble aro carmesí y rama de olivo',
  },
  {
    tier: 4,
    title: 'Campeón de Salón',
    minPoints: 60,
    nextPoints: 100,
    frameDescription: 'Aro dorado de campeón y corona',
  },
  {
    tier: 5,
    title: 'Gran Maestro Ibérico',
    minPoints: 100,
    nextPoints: 200,
    frameDescription: 'Laurel dorado y blasón carmesí',
  },
  {
    tier: 6,
    title: 'Rey del Dominó',
    minPoints: 200,
    nextPoints: null,
    frameDescription: 'Corona real, laurel completo y título dorado',
  },
];

export function getPlayerRankTier(points: number): RankTierInfo {
  let matched = RANK_TIERS[0];
  for (const tier of RANK_TIERS) {
    if (points >= tier.minPoints) {
      matched = tier;
    }
  }
  return matched;
}

export const AVATAR_SEED_LABELS: Record<AvatarSeed, { label: string; icon: string }> = {
  olive: { label: 'Olivo', icon: 'spa' },
  jamon: { label: 'Jamón', icon: 'tapas' },
  cheese: { label: 'Queso', icon: 'lunch_dining' },
  domino: { label: 'Doble 6', icon: 'casino' },
  crown: { label: 'Corona', icon: 'workspace_premium' },
};

/**
 * Classic domino championship scoring:
 * - Win table match: +2 championship points
 * - Zapatero / clean dominance bonus (rivals < 50 pts): +1 bonus point (total +3)
 * - Loss: 0 points
 */
export function calculateClassicMatchPoints(
  usScore: number,
  themScore: number
): { earnedPoints: number; isWin: boolean; isZapateroBonus: boolean } {
  const isWin = usScore >= themScore;
  if (!isWin) {
    return { earnedPoints: 0, isWin: false, isZapateroBonus: false };
  }
  const isZapateroBonus = themScore < 50;
  return {
    earnedPoints: isZapateroBonus ? 3 : 2,
    isWin: true,
    isZapateroBonus,
  };
}
