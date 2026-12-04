import {
  DominoTileData,
  MatchConfig,
  MatchResultSummary,
  PlacedTile,
  PlayerInfo,
  PlayerPipBreakdown,
  PlayerSeat,
  PlaySide,
  RoundResult,
  TeamId,
} from '../types/domino';

export const SEAT_ORDER: PlayerSeat[] = ['south', 'east', 'north', 'west'];

export function createDefaultConfig(): MatchConfig {
  return {
    roomCode: 'DOM-482',
    targetScore: 200,
    players: {
      south: { seat: 'south', name: 'Tú', team: 'us', isHuman: true },
      east: { seat: 'east', name: 'Luis', team: 'them', isHuman: false },
      north: { seat: 'north', name: 'Rosa', team: 'us', isHuman: false },
      west: { seat: 'west', name: 'Carlos', team: 'them', isHuman: false },
    },
  };
}

export function createDeck(): DominoTileData[] {
  const deck: DominoTileData[] = [];
  for (let a = 0; a <= 6; a++) {
    for (let b = a; b <= 6; b++) {
      deck.push({ id: `${a}-${b}`, a, b });
    }
  }
  return deck;
}

export function shuffleDeck(deck: DominoTileData[]): DominoTileData[] {
  const copy = [...deck];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function dealHands(): Record<PlayerSeat, DominoTileData[]> {
  const shuffled = shuffleDeck(createDeck());
  return {
    south: shuffled.slice(0, 7),
    east: shuffled.slice(7, 14),
    north: shuffled.slice(14, 21),
    west: shuffled.slice(21, 28),
  };
}

export function getNextSeat(seat: PlayerSeat): PlayerSeat {
  const idx = SEAT_ORDER.indexOf(seat);
  return SEAT_ORDER[(idx + 1) % SEAT_ORDER.length];
}

export function findDoubleSixHolder(hands: Record<PlayerSeat, DominoTileData[]>): PlayerSeat {
  for (const seat of SEAT_ORDER) {
    if (hands[seat].some((t) => t.a === 6 && t.b === 6)) {
      return seat;
    }
  }
  return 'south';
}

export function tilePipValue(tile: DominoTileData): number {
  return tile.a + tile.b;
}

export function handPipTotal(hand: DominoTileData[]): number {
  return hand.reduce((sum, t) => sum + t.a + t.b, 0);
}

export function getChainEnds(chain: PlacedTile[]): { leftEnd: number; rightEnd: number } | null {
  if (chain.length === 0) return null;
  return {
    leftEnd: chain[0].left,
    rightEnd: chain[chain.length - 1].right,
  };
}

export function getValidSidesForTile(
  tile: DominoTileData,
  chain: PlacedTile[],
  requireDoubleSix: boolean
): PlaySide[] {
  if (chain.length === 0) {
    if (requireDoubleSix && !(tile.a === 6 && tile.b === 6)) {
      return [];
    }
    return ['right'];
  }

  const ends = getChainEnds(chain);
  if (!ends) return ['right'];

  const sides: PlaySide[] = [];
  if (tile.a === ends.leftEnd || tile.b === ends.leftEnd) {
    sides.push('left');
  }
  if (tile.a === ends.rightEnd || tile.b === ends.rightEnd) {
    // Avoid offering duplicate side if both ends have identical number and chain length === 1?
    // Actually in dominoes left & right ends are distinct physical ends even if both show 6!
    sides.push('right');
  }
  return sides;
}

export function placeTileOnChain(
  tile: DominoTileData,
  side: PlaySide,
  chain: PlacedTile[],
  playedBy: PlayerSeat
): PlacedTile[] {
  const isDouble = tile.a === tile.b;

  if (chain.length === 0) {
    return [
      {
        id: tile.id,
        left: tile.a,
        right: tile.b,
        isDouble,
        playedBy,
      },
    ];
  }

  const ends = getChainEnds(chain)!;

  if (side === 'left') {
    // tile must match ends.leftEnd on its right side
    const matchRight = ends.leftEnd;
    const newLeft = tile.a === matchRight ? tile.b : tile.a;
    const placed: PlacedTile = {
      id: tile.id,
      left: newLeft,
      right: matchRight,
      isDouble,
      playedBy,
    };
    return [placed, ...chain];
  } else {
    // tile must match ends.rightEnd on its left side
    const matchLeft = ends.rightEnd;
    const newRight = tile.a === matchLeft ? tile.b : tile.a;
    const placed: PlacedTile = {
      id: tile.id,
      left: matchLeft,
      right: newRight,
      isDouble,
      playedBy,
    };
    return [...chain, placed];
  }
}

export function chooseBestAIMove(
  hand: DominoTileData[],
  chain: PlacedTile[],
  requireDoubleSix: boolean
): { tile: DominoTileData; side: PlaySide } | null {
  const candidates: Array<{ tile: DominoTileData; side: PlaySide; score: number }> = [];

  for (const tile of hand) {
    const sides = getValidSidesForTile(tile, chain, requireDoubleSix);
    for (const side of sides) {
      // Heuristic: shed high pip tiles and doubles early; prefer keeping variety
      const pipWeight = tilePipValue(tile) * 2;
      const doubleBonus = tile.a === tile.b ? 5 : 0;
      const countOfSuit = hand.filter(
        (t) => t.id !== tile.id && (t.a === tile.a || t.b === tile.a || t.a === tile.b || t.b === tile.b)
      ).length;
      candidates.push({
        tile,
        side,
        score: pipWeight + doubleBonus + countOfSuit,
      });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  return { tile: candidates[0].tile, side: candidates[0].side };
}

export function evaluateRoundEnd(
  roundNumber: number,
  reason: 'domino' | 'trancado',
  hands: Record<PlayerSeat, DominoTileData[]>,
  players: Record<PlayerSeat, PlayerInfo>,
  lastPlayedTile: DominoTileData,
  dominoWinnerSeat?: PlayerSeat
): RoundResult {
  const usSeats: PlayerSeat[] = ['south', 'north'];
  const themSeats: PlayerSeat[] = ['west', 'east'];

  const usPips = usSeats.reduce((sum, s) => sum + handPipTotal(hands[s]), 0);
  const themPips = themSeats.reduce((sum, s) => sum + handPipTotal(hands[s]), 0);

  let winnerTeam: TeamId | 'draw';
  let winnerName = 'Empate';

  if (reason === 'domino' && dominoWinnerSeat) {
    winnerTeam = players[dominoWinnerSeat].team;
    winnerName = players[dominoWinnerSeat].name;
  } else {
    if (usPips < themPips) {
      winnerTeam = 'us';
      winnerName = `${players.south.name} y ${players.north.name}`;
    } else if (themPips < usPips) {
      winnerTeam = 'them';
      winnerName = `${players.west.name} y ${players.east.name}`;
    } else {
      winnerTeam = 'draw';
    }
  }

  const usPoints = winnerTeam === 'us' ? themPips : 0;
  const themPoints = winnerTeam === 'them' ? usPips : 0;

  const losingSeats = winnerTeam === 'them' ? usSeats : themSeats;
  const losingPairBreakdown: PlayerPipBreakdown[] = losingSeats.map((seat) => ({
    seat,
    name: players[seat].name,
    team: players[seat].team,
    pips: handPipTotal(hands[seat]),
    remainingTiles: hands[seat],
  }));

  return {
    roundNumber,
    winnerTeam,
    winnerName,
    reason,
    usPoints,
    themPoints,
    losingPairBreakdown,
    winningTile: lastPlayedTile,
  };
}

/**
 * Exact faithful fixture matching /design/Puntuaci_n_y_Resultados.html (DOM-482)
 */
export const SAMPLE_DOM_482_RESULT: MatchResultSummary = {
  config: createDefaultConfig(),
  usTotalScore: 215,
  themTotalScore: 148,
  winnerTeam: 'us',
  winningTile: { id: '6-6', a: 6, b: 6 },
  isSampleDemo: true,
  rounds: [
    {
      roundNumber: 1,
      winnerTeam: 'us',
      winnerName: 'Tú',
      reason: 'domino',
      usPoints: 42,
      themPoints: 0,
      losingPairBreakdown: [],
      winningTile: { id: '4-2', a: 4, b: 2 },
    },
    {
      roundNumber: 2,
      winnerTeam: 'them',
      winnerName: 'Carlos',
      reason: 'domino',
      usPoints: 0,
      themPoints: 56,
      losingPairBreakdown: [],
      winningTile: { id: '5-5', a: 5, b: 5 },
    },
    {
      roundNumber: 3,
      winnerTeam: 'us',
      winnerName: 'Rosa',
      reason: 'domino',
      usPoints: 65,
      themPoints: 0,
      losingPairBreakdown: [],
      winningTile: { id: '3-1', a: 3, b: 1 },
    },
    {
      roundNumber: 4,
      winnerTeam: 'them',
      winnerName: 'Luis',
      reason: 'trancado',
      usPoints: 38,
      themPoints: 54,
      losingPairBreakdown: [],
      winningTile: { id: '2-0', a: 2, b: 0 },
    },
    {
      roundNumber: 5,
      winnerTeam: 'us',
      winnerName: 'Tú',
      reason: 'domino',
      usPoints: 70,
      themPoints: 38,
      losingPairBreakdown: [
        {
          seat: 'west',
          name: 'Carlos',
          team: 'them',
          pips: 38,
          remainingTiles: [
            { id: '6-5', a: 6, b: 5 },
            { id: '6-4', a: 6, b: 4 },
            { id: '5-4', a: 5, b: 4 },
            { id: '4-4', a: 4, b: 4 },
          ],
        },
        {
          seat: 'east',
          name: 'Luis',
          team: 'them',
          pips: 32,
          remainingTiles: [
            { id: '6-3', a: 6, b: 3 },
            { id: '5-3', a: 5, b: 3 },
            { id: '6-2', a: 6, b: 2 },
            { id: '5-2', a: 5, b: 2 },
          ],
        },
      ],
      winningTile: { id: '6-6', a: 6, b: 6 },
    },
  ],
};
