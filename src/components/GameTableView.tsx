import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  DominoTileData,
  MatchConfig,
  MatchResultSummary,
  PlacedTile,
  PlayerSeat,
  PlaySide,
  RoundResult,
} from '../types/domino';
import {
  chooseBestAIMove,
  dealHands,
  evaluateRoundEnd,
  findDoubleSixHolder,
  getChainEnds,
  getNextSeat,
  getValidSidesForTile,
  placeTileOnChain,
} from '../utils/dominoEngine';
import { playPassTap, playTileClack, playVictoryChime } from '../utils/sound';
import { DominoTile } from './DominoTile';

interface GameTableViewProps {
  config: MatchConfig;
  soundEnabled: boolean;
  onMatchComplete: (summary: MatchResultSummary) => void;
  onShowToast: (msg: string) => void;
}

interface RoundState {
  roundNumber: number;
  hands: Record<PlayerSeat, DominoTileData[]>;
  chain: PlacedTile[];
  currentTurn: PlayerSeat;
  consecutivePasses: number;
  lastActionText: string;
  lastPlayedTileId: string | null;
  requireDoubleSix: boolean;
  passedSeats: Partial<Record<PlayerSeat, boolean>>;
}

function initRound(roundNumber: number, starterSeat?: PlayerSeat): RoundState {
  const hands = dealHands();
  const isFirstRound = roundNumber === 1;
  const firstTurn = isFirstRound ? findDoubleSixHolder(hands) : starterSeat || 'south';

  return {
    roundNumber,
    hands,
    chain: [],
    currentTurn: firstTurn,
    consecutivePasses: 0,
    lastActionText: isFirstRound
      ? 'Ronda 1 · Sale quien tenga el doble seis (6-6)'
      : `Ronda ${roundNumber} · Mano abierta`,
    lastPlayedTileId: null,
    requireDoubleSix: isFirstRound,
    passedSeats: {},
  };
}

export const GameTableView: React.FC<GameTableViewProps> = ({
  config,
  soundEnabled,
  onMatchComplete,
  onShowToast,
}) => {
  const [roundState, setRoundState] = useState<RoundState>(() => initRound(1));
  const [completedRounds, setCompletedRounds] = useState<RoundResult[]>([]);
  const [usScore, setUsScore] = useState(0);
  const [themScore, setThemScore] = useState(0);
  const [pendingRoundResult, setPendingRoundResult] = useState<RoundResult | null>(null);
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);

  const boardScrollRef = useRef<HTMLDivElement | null>(null);

  const chainEnds = useMemo(() => getChainEnds(roundState.chain), [roundState.chain]);

  const humanHand = roundState.hands.south;
  const isHumanTurn = roundState.currentTurn === 'south' && !pendingRoundResult;

  const playableMap = useMemo(() => {
    const map: Record<string, PlaySide[]> = {};
    for (const tile of humanHand) {
      map[tile.id] = getValidSidesForTile(
        tile,
        roundState.chain,
        roundState.requireDoubleSix && roundState.chain.length === 0
      );
    }
    return map;
  }, [humanHand, roundState.chain, roundState.requireDoubleSix]);

  const humanHasMove = useMemo(
    () => Object.values(playableMap).some((sides) => sides.length > 0),
    [playableMap]
  );

  // Scroll board smoothly when chain grows
  useEffect(() => {
    if (boardScrollRef.current) {
      boardScrollRef.current.scrollLeft = boardScrollRef.current.scrollWidth / 2 - boardScrollRef.current.clientWidth / 2;
    }
  }, [roundState.chain.length]);

  const executeMove = (seat: PlayerSeat, tile: DominoTileData, side: PlaySide) => {
    playTileClack(soundEnabled);
    setSelectedTileId(null);

    const newChain = placeTileOnChain(tile, side, roundState.chain, seat);
    const newHand = roundState.hands[seat].filter((t) => t.id !== tile.id);
    const nextHands = { ...roundState.hands, [seat]: newHand };
    const playerName = config.players[seat].name;

    // Check Dominó (empty hand)
    if (newHand.length === 0) {
      const result = evaluateRoundEnd(
        roundState.roundNumber,
        'domino',
        nextHands,
        config.players,
        tile,
        seat
      );
      const nextUs = usScore + result.usPoints;
      const nextThem = themScore + result.themPoints;
      setRoundState((prev) => ({
        ...prev,
        hands: nextHands,
        chain: newChain,
        lastPlayedTileId: tile.id,
        lastActionText: `¡Dominó de ${playerName}! (+${
          result.winnerTeam === 'us' ? result.usPoints : result.themPoints
        } pts)`,
      }));
      setUsScore(nextUs);
      setThemScore(nextThem);
      setCompletedRounds((prev) => [...prev, result]);
      setPendingRoundResult(result);
      playVictoryChime(soundEnabled);
      return;
    }

    const nextSeat = getNextSeat(seat);
    setRoundState((prev) => ({
      ...prev,
      hands: nextHands,
      chain: newChain,
      currentTurn: nextSeat,
      consecutivePasses: 0,
      lastPlayedTileId: tile.id,
      requireDoubleSix: false,
      passedSeats: {},
      lastActionText: `${playerName} jugó ${tile.a}-${tile.b}`,
    }));
  };

  const executePass = (seat: PlayerSeat) => {
    playPassTap(soundEnabled);
    setSelectedTileId(null);

    const playerName = config.players[seat].name;
    const nextPasses = roundState.consecutivePasses + 1;

    if (nextPasses >= 4) {
      const lastPlaced = roundState.chain[roundState.chain.length - 1];
      const fallbackTile: DominoTileData = lastPlaced
        ? { id: lastPlaced.id, a: lastPlaced.left, b: lastPlaced.right }
        : { id: '6-6', a: 6, b: 6 };

      const result = evaluateRoundEnd(
        roundState.roundNumber,
        'trancado',
        roundState.hands,
        config.players,
        fallbackTile
      );

      const nextUs = usScore + result.usPoints;
      const nextThem = themScore + result.themPoints;
      setUsScore(nextUs);
      setThemScore(nextThem);
      setCompletedRounds((prev) => [...prev, result]);
      setPendingRoundResult(result);
      setRoundState((prev) => ({
        ...prev,
        consecutivePasses: nextPasses,
        lastActionText: 'Juego trancado · Se cuentan las fichas',
      }));
      playVictoryChime(soundEnabled);
      return;
    }

    const nextSeat = getNextSeat(seat);
    setRoundState((prev) => ({
      ...prev,
      currentTurn: nextSeat,
      consecutivePasses: nextPasses,
      passedSeats: { ...prev.passedSeats, [seat]: true },
      lastActionText: `${playerName} pasó turno`,
    }));
  };

  // AI Turn automation
  useEffect(() => {
    if (pendingRoundResult) return;
    const currentSeat = roundState.currentTurn;
    const currentPlayer = config.players[currentSeat];
    if (currentPlayer.isHuman) return;

    const timer = window.setTimeout(() => {
      const aiHand = roundState.hands[currentSeat];
      const require66 = roundState.requireDoubleSix && roundState.chain.length === 0;
      const move = chooseBestAIMove(aiHand, roundState.chain, require66);
      if (move) {
        executeMove(currentSeat, move.tile, move.side);
      } else {
        executePass(currentSeat);
      }
    }, 580);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roundState.currentTurn, roundState.chain.length, roundState.consecutivePasses, pendingRoundResult]);

  const handleTileClick = (tile: DominoTileData) => {
    if (!isHumanTurn) return;
    const sides = playableMap[tile.id] || [];
    if (sides.length === 0) return;

    // If only 1 valid side (or board is empty), play immediately
    if (sides.length === 1 || roundState.chain.length === 0) {
      executeMove('south', tile, sides[0]);
      return;
    }

    // If both ends match and ends have the exact same value, play right immediately
    if (chainEnds && chainEnds.leftEnd === chainEnds.rightEnd) {
      executeMove('south', tile, 'right');
      return;
    }

    // Otherwise toggle selection so player picks Left or Right end
    setSelectedTileId((prev) => (prev === tile.id ? null : tile.id));
  };

  const selectedTile = useMemo(
    () => humanHand.find((t) => t.id === selectedTileId) || null,
    [humanHand, selectedTileId]
  );

  const matchWinnerReached = usScore >= config.targetScore || themScore >= config.targetScore;

  const handleContinueAfterRound = () => {
    if (!pendingRoundResult) return;

    if (matchWinnerReached) {
      const winnerTeam = usScore >= themScore ? 'us' : 'them';
      onMatchComplete({
        config,
        usTotalScore: usScore,
        themTotalScore: themScore,
        winnerTeam,
        rounds: completedRounds,
        winningTile: pendingRoundResult.winningTile,
        isSampleDemo: false,
      });
      return;
    }

    const nextStarter: PlayerSeat =
      pendingRoundResult.winnerTeam === 'us'
        ? 'south'
        : pendingRoundResult.winnerTeam === 'them'
        ? 'east'
        : getNextSeat(roundState.currentTurn);

    setPendingRoundResult(null);
    setRoundState(initRound(roundState.roundNumber + 1, nextStarter));
    onShowToast(`Ronda ${roundState.roundNumber + 1} iniciada`);
  };

  const SeatBadge = ({ seat }: { seat: PlayerSeat }) => {
    const info = config.players[seat];
    const count = roundState.hands[seat].length;
    const isTurn = roundState.currentTurn === seat && !pendingRoundResult;
    const passed = roundState.passedSeats[seat];

    return (
      <div
        className={`rounded-xl px-3 py-2 border transition-colors flex items-center justify-between gap-2 ${
          isTurn
            ? 'bg-light-tertiary-container border-light-secondary shadow-xs'
            : 'bg-light-surface-container-lowest border-light-outline-variant'
        }`}
      >
        <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="font-title text-[14px] font-bold text-light-on-surface truncate">
              {info.name}
            </span>
            {seat === 'north' && (
              <span className="font-label text-[11px] font-bold text-light-primary">
                Pareja
              </span>
            )}
          </div>
          <span className="font-mono text-[12px] text-light-on-surface-variant tabular-nums">
            {passed ? 'Pasó' : isTurn ? 'Jugando…' : `${count} ${count === 1 ? 'ficha' : 'fichas'}`}
          </span>
        </div>
        <div className="flex items-center gap-0.5 shrink-0" aria-hidden="true">
          {Array.from({ length: Math.min(count, 4) }).map((_, i) => (
            <span
              key={i}
              className="w-2 h-3.5 rounded-[2px] bg-light-secondary inline-block"
            />
          ))}
          {count > 4 && (
            <span className="font-mono text-[11px] font-semibold text-light-on-surface-variant ml-0.5">
              +{count - 4}
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <main className="flex-1 w-full max-w-md lg:max-w-5xl mx-auto px-4 py-3 flex flex-col gap-3">
      {/* Live Scoreboard Strip */}
      <section
        aria-label="Marcador en vivo"
        className="grid grid-cols-3 gap-2 items-stretch"
      >
        <div className="bg-light-surface-container-lowest border-2 border-light-primary rounded-xl px-3 py-2 flex flex-col justify-between">
          <span className="font-label text-[12px] font-bold text-light-primary">
            Nosotros
          </span>
          <div className="flex items-baseline gap-1">
            <span className="font-headline text-[24px] leading-[28px] font-extrabold text-light-primary tabular-nums">
              {usScore}
            </span>
            <span className="font-mono text-[12px] text-light-on-surface-variant tabular-nums">
              / {config.targetScore}
            </span>
          </div>
        </div>

        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl px-3 py-2 flex flex-col items-center justify-center text-center">
          <span className="font-label text-[12px] font-bold text-light-on-surface-variant">
            Ronda {roundState.roundNumber}
          </span>
          <span className="font-mono text-[13px] font-semibold text-light-on-surface tabular-nums">
            {chainEnds ? `${chainEnds.leftEnd} · ${chainEnds.rightEnd}` : 'Salida'}
          </span>
        </div>

        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl px-3 py-2 flex flex-col justify-between items-end">
          <span className="font-label text-[12px] font-bold text-light-on-surface-variant">
            Rivales
          </span>
          <div className="flex items-baseline gap-1">
            <span className="font-headline text-[24px] leading-[28px] font-extrabold text-light-on-surface tabular-nums">
              {themScore}
            </span>
            <span className="font-mono text-[12px] text-light-on-surface-variant tabular-nums">
              / {config.targetScore}
            </span>
          </div>
        </div>
      </section>

      {/* AI Seats Row */}
      <section aria-label="Jugadores en mesa" className="grid grid-cols-3 gap-2">
        <SeatBadge seat="west" />
        <SeatBadge seat="north" />
        <SeatBadge seat="east" />
      </section>

      {/* Center Domino Board */}
      <section
        aria-label="Mesa de juego"
        className="flex-1 min-h-[220px] lg:min-h-[280px] bg-light-surface-container-lowest border border-light-outline-variant rounded-2xl p-3 flex flex-col justify-between gap-2"
      >
        <div className="flex items-center justify-between gap-2 border-b border-light-outline-variant pb-2">
          <span className="font-body text-[14px] font-bold text-light-on-surface truncate">
            {roundState.lastActionText}
          </span>
          {chainEnds && (
            <span className="font-mono text-[12px] font-semibold text-light-primary tabular-nums shrink-0">
              Puntas: [{chainEnds.leftEnd}] y [{chainEnds.rightEnd}]
            </span>
          )}
        </div>

        {roundState.chain.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-8 gap-2">
            <DominoTile left={6} right={6} size="md" allCrimsonPips />
            <p className="font-body text-[14px] text-light-on-surface-variant">
              {roundState.requireDoubleSix
                ? 'Esperando la salida del doble seis (6-6)…'
                : 'Esperando la primera ficha de la ronda…'}
            </p>
          </div>
        ) : (
          <div
            ref={boardScrollRef}
            className="flex-1 overflow-x-auto overflow-y-hidden flex items-center py-4 px-2"
          >
            <div className="flex items-center gap-1 mx-auto min-w-max">
              {roundState.chain.map((tile) => {
                const isLast = tile.id === roundState.lastPlayedTileId;
                return (
                  <div
                    key={tile.id}
                    className={`transition-transform duration-150 ${
                      isLast ? 'ring-2 ring-light-tertiary-container rounded-md scale-[1.03]' : ''
                    }`}
                  >
                    <DominoTile
                      left={tile.left}
                      right={tile.right}
                      orientation={tile.isDouble ? 'vertical' : 'horizontal'}
                      size="sm"
                      allCrimsonPips={tile.left === 6 && tile.right === 6}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Dual-End Choice Prompt when tile fits both ends */}
        {selectedTile && chainEnds && isHumanTurn && (
          <div className="bg-light-tertiary-container border-2 border-light-secondary rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2">
            <span className="font-label text-[14px] font-bold text-light-on-tertiary-container">
              ¿En qué punta colocas {selectedTile.a}-{selectedTile.b}?
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => executeMove('south', selectedTile, 'left')}
                className="px-4 py-2 rounded-full bg-light-secondary text-light-on-secondary font-label text-[13px] font-bold hover:opacity-90 active:scale-95 cursor-pointer"
              >
                Izquierda ({chainEnds.leftEnd})
              </button>
              <button
                type="button"
                onClick={() => executeMove('south', selectedTile, 'right')}
                className="px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-[13px] font-bold hover:bg-light-primary-container active:scale-95 cursor-pointer"
              >
                Derecha ({chainEnds.rightEnd})
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Human Player Hand (Tú) */}
      <section
        aria-label="Tus fichas"
        className="bg-light-surface-container-lowest border border-light-outline-variant rounded-2xl p-3 flex flex-col gap-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-title text-[16px] font-bold text-light-on-surface">
              Tus fichas
            </span>
            <span className="font-mono text-[13px] font-semibold text-light-on-surface-variant tabular-nums">
              ({humanHand.length})
            </span>
          </div>

          {isHumanTurn ? (
            humanHasMove ? (
              <span className="font-label text-[13px] font-bold text-light-primary">
                Tu turno · Toca una ficha marcada
              </span>
            ) : (
              <button
                type="button"
                onClick={() => executePass('south')}
                className="px-4 py-2 rounded-full bg-light-secondary text-light-on-secondary font-label text-[14px] font-bold hover:opacity-90 active:scale-95 cursor-pointer"
              >
                Pasar turno
              </button>
            )
          ) : (
            <span className="font-body text-[13px] text-light-on-surface-variant">
              Turno de {config.players[roundState.currentTurn].name}…
            </span>
          )}
        </div>

        <div className="flex items-center justify-start sm:justify-center gap-2 overflow-x-auto pb-1 pt-2 px-1">
          {humanHand.map((tile) => {
            const sides = playableMap[tile.id] || [];
            const canPlay = isHumanTurn && sides.length > 0;
            return (
              <DominoTile
                key={tile.id}
                left={tile.a}
                right={tile.b}
                orientation="vertical"
                size="md"
                allCrimsonPips={tile.a === 6 && tile.b === 6}
                playable={canPlay}
                selected={selectedTileId === tile.id}
                dimmed={isHumanTurn && !canPlay}
                onClick={() => handleTileClick(tile)}
                ariaLabel={`Jugar ficha ${tile.a}-${tile.b}`}
              />
            );
          })}
        </div>
      </section>

      {/* Round End Modal Sheet */}
      {pendingRoundResult && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="round-end-title"
          className="fixed inset-0 z-30 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-light-surface-container-lowest border-2 border-light-secondary rounded-2xl p-5 flex flex-col gap-4 shadow-xl">
            <div className="bg-light-tertiary-container border-2 border-light-secondary rounded-xl p-4 flex items-center justify-between gap-3">
              <div>
                <span className="font-label text-[13px] font-bold text-light-on-tertiary-container">
                  {pendingRoundResult.reason === 'domino' ? '¡Dominó!' : 'Juego trancado'} · Ronda{' '}
                  {pendingRoundResult.roundNumber}
                </span>
                <h2
                  id="round-end-title"
                  className="font-headline text-[22px] leading-[28px] font-extrabold text-light-on-tertiary-container"
                >
                  {pendingRoundResult.winnerTeam === 'us'
                    ? `Ganamos +${pendingRoundResult.usPoints} pts`
                    : pendingRoundResult.winnerTeam === 'them'
                    ? `Rivales +${pendingRoundResult.themPoints} pts`
                    : 'Ronda empatada (0 pts)'}
                </h2>
              </div>
              <DominoTile
                left={pendingRoundResult.winningTile.a}
                right={pendingRoundResult.winningTile.b}
                size="sm"
                allCrimsonPips
              />
            </div>

            {pendingRoundResult.losingPairBreakdown.length > 0 && (
              <div className="flex flex-col gap-2">
                <span className="font-label text-[14px] font-bold text-light-on-surface">
                  Fichas restantes contadas
                </span>
                {pendingRoundResult.losingPairBreakdown.map((item) => (
                  <div
                    key={item.seat}
                    className="bg-light-surface-container-low rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="flex flex-col gap-1">
                      <span className="font-body text-[14px] font-bold text-light-on-surface">
                        Fichas de {item.name}
                      </span>
                      <div className="flex flex-wrap items-center gap-1">
                        {item.remainingTiles.map((t) => (
                          <span
                            key={t.id}
                            className="font-mono text-[12px] px-1.5 py-0.5 rounded bg-light-surface-container-lowest border border-light-outline-variant tabular-nums"
                          >
                            {t.a}-{t.b}
                          </span>
                        ))}
                      </div>
                    </div>
                    <span className="font-mono text-[16px] font-semibold text-light-on-surface tabular-nums shrink-0">
                      {item.pips} pts
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="bg-light-surface-container-low rounded-xl p-2.5 border border-light-primary">
                <span className="font-label text-[12px] font-bold text-light-primary block">
                  Nosotros
                </span>
                <span className="font-headline text-[24px] font-extrabold text-light-primary tabular-nums">
                  {usScore} pts
                </span>
              </div>
              <div className="bg-light-surface-container-low rounded-xl p-2.5 border border-light-outline-variant">
                <span className="font-label text-[12px] font-bold text-light-on-surface-variant block">
                  Rivales
                </span>
                <span className="font-headline text-[24px] font-extrabold text-light-on-surface tabular-nums">
                  {themScore} pts
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleContinueAfterRound}
              className="w-full inline-flex items-center justify-center gap-2 bg-light-primary text-light-on-primary rounded-full px-6 py-3.5 font-label text-[16px] font-bold hover:bg-light-primary-container active:scale-95 transition-transform cursor-pointer"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                {matchWinnerReached ? 'emoji_events' : 'arrow_forward'}
              </span>
              <span>
                {matchWinnerReached
                  ? 'Ver puntuación y resultados'
                  : `Siguiente ronda (${roundState.roundNumber + 1})`}
              </span>
            </button>
          </div>
        </div>
      )}
    </main>
  );
};
