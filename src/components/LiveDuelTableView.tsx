import React, { useEffect, useMemo, useRef, useState } from 'react';
import { doc, onSnapshot, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  DominoTileData,
  LiveMatch,
  MatchConfig,
  MatchResultSummary,
  PlayerInfo,
  PlayerProfile,
  PlayerSeat,
  PlaySide,
  RoundResult,
  TeamId,
} from '../types/domino';
import {
  chooseBestAIMove,
  dealHands,
  evaluateRoundEnd,
  getChainEnds,
  getNextSeat,
  getValidSidesForTile,
  placeTileOnChain,
} from '../utils/dominoEngine';
import { playPassTap, playTileClack, playVictoryChime } from '../utils/sound';
import { DominoTile } from './DominoTile';

const TURN_DURATION_MS = 25000;

interface LiveDuelTableViewProps {
  matchId: string;
  currentUid: string;
  playerProfile: PlayerProfile;
  soundEnabled: boolean;
  onDuelFinished: (summary: MatchResultSummary, match: LiveMatch) => void;
  onShowToast: (msg: string) => void;
}

export const LiveDuelTableView: React.FC<LiveDuelTableViewProps> = ({
  matchId,
  currentUid,
  soundEnabled,
  onDuelFinished,
  onShowToast,
}) => {
  const [match, setMatch] = useState<LiveMatch | null>(null);
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(25);
  const [confirmAbandon, setConfirmAbandon] = useState(false);

  const boardScrollRef = useRef<HTMLDivElement | null>(null);
  const completedRef = useRef(false);
  const updatingRef = useRef(false);

  // Subscribe to live match document
  useEffect(() => {
    const matchPath = `liveMatches/${matchId}`;
    const unsub = onSnapshot(
      doc(db, 'liveMatches', matchId),
      (snap) => {
        if (snap.exists()) {
          setMatch(snap.data() as LiveMatch);
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, matchPath)
    );
    return () => unsub();
  }, [matchId]);

  const isChallenger = match ? currentUid === match.challengerUid : false;
  const mySeat: PlayerSeat = isChallenger ? 'south' : 'west';
  const myTeam: TeamId = isChallenger ? 'us' : 'them';

  const playersMap: Record<PlayerSeat, PlayerInfo> | null = useMemo(() => {
    if (!match) return null;
    return {
      south: { seat: 'south', name: match.challengerName, team: 'us', isHuman: true },
      north: { seat: 'north', name: 'Rosa', team: 'us', isHuman: false },
      west: { seat: 'west', name: match.targetName, team: 'them', isHuman: true },
      east: { seat: 'east', name: 'Luis', team: 'them', isHuman: false },
    };
  }, [match]);

  // Detect match finished or abandoned and convert to MatchResultSummary
  useEffect(() => {
    if (!match || !playersMap) return;
    if ((match.status === 'finished' || match.status === 'abandoned') && !completedRef.current) {
      completedRef.current = true;
      playVictoryChime(soundEnabled);

      const finalWinner: TeamId =
        match.winnerTeam === 'us' || match.winnerTeam === 'them'
          ? match.winnerTeam
          : match.usScore >= match.themScore
          ? 'us'
          : 'them';

      const mappedConfig: MatchConfig = {
        roomCode: `RETO-${match.id.slice(-4).toUpperCase()}`,
        targetScore: match.targetScore,
        players: playersMap,
      };

      const mappedRounds: RoundResult[] = match.roundsSummary.map((r) => ({
        roundNumber: r.roundNumber,
        winnerTeam: r.usPoints >= r.themPoints ? 'us' : 'them',
        winnerName: r.winnerName,
        reason: r.reason,
        usPoints: r.usPoints,
        themPoints: r.themPoints,
        losingPairBreakdown: [],
        winningTile: { id: '6-6', a: 6, b: 6 },
      }));

      const lastPlaced = match.chain[match.chain.length - 1];
      const winningTile: DominoTileData = lastPlaced
        ? { id: lastPlaced.id, a: lastPlaced.left, b: lastPlaced.right }
        : { id: '6-6', a: 6, b: 6 };

      onDuelFinished(
        {
          config: mappedConfig,
          usTotalScore: match.usScore,
          themTotalScore: match.themScore,
          winnerTeam: finalWinner,
          rounds: mappedRounds,
          winningTile,
          isLiveDuel: true,
        },
        match
      );
    }
  }, [match, playersMap, soundEnabled, onDuelFinished]);

  // Turn countdown clock ("al tirón")
  useEffect(() => {
    if (!match || match.status !== 'active') {
      setSecondsLeft(0);
      return;
    }

    const tick = () => {
      const remaining = Math.max(0, Math.ceil((match.turnDeadlineMs - Date.now()) / 1000));
      setSecondsLeft(remaining);
    };
    tick();
    const interval = window.setInterval(tick, 500);
    return () => window.clearInterval(interval);
  }, [match]);

  // Center board scroll
  useEffect(() => {
    if (boardScrollRef.current) {
      boardScrollRef.current.scrollLeft =
        boardScrollRef.current.scrollWidth / 2 - boardScrollRef.current.clientWidth / 2;
    }
  }, [match?.chain.length]);

  const applyMoveToFirestore = async (
    currentMatch: LiveMatch,
    seat: PlayerSeat,
    tile: DominoTileData,
    side: PlaySide
  ) => {
    if (updatingRef.current || !playersMap) return;
    updatingRef.current = true;
    try {
      const newChain = placeTileOnChain(tile, side, currentMatch.chain, seat);
      const newHand = currentMatch.hands[seat].filter((t) => t.id !== tile.id);
      const nextHands = { ...currentMatch.hands, [seat]: newHand };
      const playerName = playersMap[seat].name;

      if (newHand.length === 0) {
        const result = evaluateRoundEnd(
          currentMatch.roundNumber,
          'domino',
          nextHands,
          playersMap,
          tile,
          seat
        );
        const nextUs = currentMatch.usScore + result.usPoints;
        const nextThem = currentMatch.themScore + result.themPoints;
        const reachedTarget =
          nextUs >= currentMatch.targetScore || nextThem >= currentMatch.targetScore;
        const finalWinner: '' | TeamId = reachedTarget
          ? nextUs >= nextThem
            ? 'us'
            : 'them'
          : '';

        const nextSummary = [
          ...currentMatch.roundsSummary,
          {
            roundNumber: currentMatch.roundNumber,
            usPoints: result.usPoints,
            themPoints: result.themPoints,
            winnerName: result.winnerName,
            reason: result.reason,
          },
        ];

        await updateDoc(doc(db, 'liveMatches', currentMatch.id), {
          hands: nextHands,
          chain: newChain,
          usScore: nextUs,
          themScore: nextThem,
          lastPlayedTileId: tile.id,
          lastActionText: `¡Dominó de ${playerName}! (+${
            result.winnerTeam === 'us' ? result.usPoints : result.themPoints
          } pts)`,
          roundsSummary: nextSummary,
          status: reachedTarget ? 'finished' : 'round_pause',
          winnerTeam: finalWinner,
          turnDeadlineMs: Date.now() + 5000,
          updatedAt: serverTimestamp(),
        });
        return;
      }

      const nextSeat = getNextSeat(seat);
      await updateDoc(doc(db, 'liveMatches', currentMatch.id), {
        hands: nextHands,
        chain: newChain,
        currentTurn: nextSeat,
        consecutivePasses: 0,
        requireDoubleSix: false,
        lastPlayedTileId: tile.id,
        lastActionText: `${playerName} jugó ${tile.a}-${tile.b}`,
        turnDeadlineMs: Date.now() + TURN_DURATION_MS,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `liveMatches/${currentMatch.id}`);
    } finally {
      updatingRef.current = false;
    }
  };

  const applyPassToFirestore = async (currentMatch: LiveMatch, seat: PlayerSeat) => {
    if (updatingRef.current || !playersMap) return;
    updatingRef.current = true;
    try {
      const playerName = playersMap[seat].name;
      const nextPasses = currentMatch.consecutivePasses + 1;

      if (nextPasses >= 4) {
        const lastPlaced = currentMatch.chain[currentMatch.chain.length - 1];
        const fallbackTile: DominoTileData = lastPlaced
          ? { id: lastPlaced.id, a: lastPlaced.left, b: lastPlaced.right }
          : { id: '6-6', a: 6, b: 6 };

        const result = evaluateRoundEnd(
          currentMatch.roundNumber,
          'trancado',
          currentMatch.hands,
          playersMap,
          fallbackTile
        );
        const nextUs = currentMatch.usScore + result.usPoints;
        const nextThem = currentMatch.themScore + result.themPoints;
        const reachedTarget =
          nextUs >= currentMatch.targetScore || nextThem >= currentMatch.targetScore;
        const finalWinner: '' | TeamId = reachedTarget
          ? nextUs >= nextThem
            ? 'us'
            : 'them'
          : '';

        const nextSummary = [
          ...currentMatch.roundsSummary,
          {
            roundNumber: currentMatch.roundNumber,
            usPoints: result.usPoints,
            themPoints: result.themPoints,
            winnerName: result.winnerName,
            reason: result.reason,
          },
        ];

        await updateDoc(doc(db, 'liveMatches', currentMatch.id), {
          consecutivePasses: nextPasses,
          usScore: nextUs,
          themScore: nextThem,
          lastActionText: 'Juego trancado · Conteo de pintas',
          roundsSummary: nextSummary,
          status: reachedTarget ? 'finished' : 'round_pause',
          winnerTeam: finalWinner,
          turnDeadlineMs: Date.now() + 5000,
          updatedAt: serverTimestamp(),
        });
        return;
      }

      const nextSeat = getNextSeat(seat);
      await updateDoc(doc(db, 'liveMatches', currentMatch.id), {
        currentTurn: nextSeat,
        consecutivePasses: nextPasses,
        lastActionText: `${playerName} pasó turno`,
        turnDeadlineMs: Date.now() + TURN_DURATION_MS,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `liveMatches/${currentMatch.id}`);
    } finally {
      updatingRef.current = false;
    }
  };

  // Drive AI turns (Challenger host drives east/north AI) + auto-advance rounds + turn timeout enforcement
  useEffect(() => {
    if (!match || !playersMap) return;

    // Auto-start next round after short pause (Al tirón!)
    if (match.status === 'round_pause' && isChallenger) {
      const timer = window.setTimeout(async () => {
        if (updatingRef.current) return;
        updatingRef.current = true;
        try {
          const freshHands = dealHands();
          const lastRound = match.roundsSummary[match.roundsSummary.length - 1];
          const starter: PlayerSeat =
            lastRound && lastRound.usPoints >= lastRound.themPoints ? 'south' : 'west';
          await updateDoc(doc(db, 'liveMatches', match.id), {
            roundNumber: match.roundNumber + 1,
            hands: freshHands,
            chain: [],
            currentTurn: starter,
            consecutivePasses: 0,
            requireDoubleSix: false,
            lastPlayedTileId: '',
            lastActionText: `Ronda ${match.roundNumber + 1} · Partida al tirón`,
            status: 'active',
            turnDeadlineMs: Date.now() + TURN_DURATION_MS,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `liveMatches/${match.id}`);
        } finally {
          updatingRef.current = false;
        }
      }, 2800);
      return () => window.clearTimeout(timer);
    }

    if (match.status !== 'active') return;

    const turnSeat = match.currentTurn;
    const turnPlayer = playersMap[turnSeat];

    // AI seat turn driven by challenger host
    if (!turnPlayer.isHuman && isChallenger) {
      const aiTimer = window.setTimeout(() => {
        const aiHand = match.hands[turnSeat];
        const req66 = match.requireDoubleSix && match.chain.length === 0;
        const move = chooseBestAIMove(aiHand, match.chain, req66);
        if (move) {
          applyMoveToFirestore(match, turnSeat, move.tile, move.side);
        } else {
          applyPassToFirestore(match, turnSeat);
        }
      }, 650);
      return () => window.clearTimeout(aiTimer);
    }

    // Human turn timeout enforcement ("al tirón", never stalls!)
    if (turnPlayer.isHuman) {
      const isMyTurn = turnSeat === mySeat;
      const graceDelay = isMyTurn ? 200 : 2200;
      const msUntilDeadline = Math.max(0, match.turnDeadlineMs - Date.now()) + graceDelay;

      const timeoutTimer = window.setTimeout(() => {
        const hand = match.hands[turnSeat];
        const req66 = match.requireDoubleSix && match.chain.length === 0;
        const autoMove = chooseBestAIMove(hand, match.chain, req66);
        if (isMyTurn) {
          onShowToast('Tiempo agotado · Jugada automática al tirón');
        }
        if (autoMove) {
          applyMoveToFirestore(match, turnSeat, autoMove.tile, autoMove.side);
        } else {
          applyPassToFirestore(match, turnSeat);
        }
      }, msUntilDeadline);

      return () => window.clearTimeout(timeoutTimer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match, isChallenger, mySeat]);

  const chainEnds = useMemo(() => (match ? getChainEnds(match.chain) : null), [match]);
  const myHand = match ? match.hands[mySeat] : [];
  const isMyTurn = Boolean(match && match.status === 'active' && match.currentTurn === mySeat);

  const playableMap = useMemo(() => {
    const map: Record<string, PlaySide[]> = {};
    if (!match) return map;
    for (const tile of myHand) {
      map[tile.id] = getValidSidesForTile(
        tile,
        match.chain,
        match.requireDoubleSix && match.chain.length === 0
      );
    }
    return map;
  }, [myHand, match]);

  const humanHasMove = useMemo(
    () => Object.values(playableMap).some((s) => s.length > 0),
    [playableMap]
  );

  const handleTileClick = (tile: DominoTileData) => {
    if (!match || !isMyTurn) return;
    const sides = playableMap[tile.id] || [];
    if (sides.length === 0) return;

    if (sides.length === 1 || match.chain.length === 0) {
      playTileClack(soundEnabled);
      setSelectedTileId(null);
      applyMoveToFirestore(match, mySeat, tile, sides[0]);
      return;
    }

    if (chainEnds && chainEnds.leftEnd === chainEnds.rightEnd) {
      playTileClack(soundEnabled);
      setSelectedTileId(null);
      applyMoveToFirestore(match, mySeat, tile, 'right');
      return;
    }

    setSelectedTileId((prev) => (prev === tile.id ? null : tile.id));
  };

  const handleAbandonMatch = async () => {
    if (!match) return;
    const opponentTeam: TeamId = myTeam === 'us' ? 'them' : 'us';
    try {
      await updateDoc(doc(db, 'liveMatches', match.id), {
        status: 'abandoned',
        winnerTeam: opponentTeam,
        lastActionText: `${playersMap?.[mySeat].name || 'Un jugador'} abandonó la mesa`,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `liveMatches/${match.id}`);
    }
  };

  if (!match || !playersMap) {
    return (
      <main className="flex-1 w-full max-w-md lg:max-w-5xl mx-auto px-4 py-8 flex items-center justify-center">
        <p className="font-body text-[15px] text-light-on-surface-variant">
          Conectando a la mesa en directo…
        </p>
      </main>
    );
  }

  const otherSeats: PlayerSeat[] = (['west', 'north', 'east', 'south'] as PlayerSeat[]).filter(
    (s) => s !== mySeat
  );

  const selectedTile = myHand.find((t) => t.id === selectedTileId) || null;

  return (
    <main className="flex-1 w-full max-w-md lg:max-w-5xl mx-auto px-4 py-3 flex flex-col gap-3">
      {/* Live "Al Tirón" Mode Banner & Turn Clock */}
      <section className="bg-light-tertiary-container border-2 border-light-secondary rounded-xl px-3.5 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="material-symbols-outlined text-[20px] text-light-primary shrink-0" aria-hidden="true">
            bolt
          </span>
          <span className="font-label text-[13px] font-bold text-light-on-tertiary-container truncate">
            Partida al tirón · Sin pausas entre días
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`font-mono text-[14px] font-bold tabular-nums px-2.5 py-0.5 rounded-full border border-light-secondary ${
              secondsLeft <= 7
                ? 'bg-light-primary text-light-on-primary'
                : 'bg-light-surface-container-lowest text-light-on-surface'
            }`}
          >
            {match.status === 'round_pause' ? 'Siguiente ronda…' : `${secondsLeft}s`}
          </span>
          <button
            type="button"
            onClick={() => setConfirmAbandon(true)}
            className="font-label text-[12px] font-bold text-light-on-tertiary-container underline underline-offset-2 cursor-pointer"
          >
            Abandonar
          </button>
        </div>
      </section>

      {/* Scoreboard Strip */}
      <section className="grid grid-cols-3 gap-2 items-stretch">
        <div
          className={`bg-light-surface-container-lowest rounded-xl px-3 py-2 flex flex-col justify-between ${
            myTeam === 'us' ? 'border-2 border-light-primary' : 'border border-light-outline-variant'
          }`}
        >
          <span className="font-label text-[12px] font-bold text-light-primary truncate">
            {match.challengerName} + Rosa
          </span>
          <div className="flex items-baseline gap-1">
            <span className="font-headline text-[24px] leading-[28px] font-extrabold text-light-primary tabular-nums">
              {match.usScore}
            </span>
            <span className="font-mono text-[12px] text-light-on-surface-variant tabular-nums">
              / {match.targetScore}
            </span>
          </div>
        </div>

        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl px-3 py-2 flex flex-col items-center justify-center text-center">
          <span className="font-label text-[12px] font-bold text-light-on-surface-variant">
            Ronda {match.roundNumber}
          </span>
          <span className="font-mono text-[13px] font-semibold text-light-on-surface tabular-nums">
            {chainEnds ? `${chainEnds.leftEnd} · ${chainEnds.rightEnd}` : 'Salida'}
          </span>
        </div>

        <div
          className={`bg-light-surface-container-lowest rounded-xl px-3 py-2 flex flex-col justify-between items-end ${
            myTeam === 'them' ? 'border-2 border-light-primary' : 'border border-light-outline-variant'
          }`}
        >
          <span className="font-label text-[12px] font-bold text-light-on-surface-variant truncate">
            {match.targetName} + Luis
          </span>
          <div className="flex items-baseline gap-1">
            <span className="font-headline text-[24px] leading-[28px] font-extrabold text-light-on-surface tabular-nums">
              {match.themScore}
            </span>
            <span className="font-mono text-[12px] text-light-on-surface-variant tabular-nums">
              / {match.targetScore}
            </span>
          </div>
        </div>
      </section>

      {/* Other 3 Seats */}
      <section className="grid grid-cols-3 gap-2">
        {otherSeats.map((seat) => {
          const info = playersMap[seat];
          const count = match.hands[seat].length;
          const isTurn = match.currentTurn === seat && match.status === 'active';
          const isPartner = info.team === myTeam;
          return (
            <div
              key={seat}
              className={`rounded-xl px-3 py-2 border flex items-center justify-between gap-2 ${
                isTurn
                  ? 'bg-light-tertiary-container border-light-secondary shadow-xs'
                  : 'bg-light-surface-container-lowest border-light-outline-variant'
              }`}
            >
              <div className="flex flex-col min-w-0">
                <span className="font-title text-[13px] font-bold text-light-on-surface truncate">
                  {info.name} {isPartner ? '(Pareja)' : ''}
                </span>
                <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                  {isTurn ? 'Jugando…' : `${count} fichas`}
                </span>
              </div>
              <span className="font-mono text-[13px] font-bold text-light-primary tabular-nums">
                {count}
              </span>
            </div>
          );
        })}
      </section>

      {/* Center Domino Board */}
      <section className="flex-1 min-h-[210px] lg:min-h-[260px] bg-light-surface-container-lowest border border-light-outline-variant rounded-2xl p-3 flex flex-col justify-between gap-2">
        <div className="flex items-center justify-between gap-2 border-b border-light-outline-variant pb-2">
          <span className="font-body text-[14px] font-bold text-light-on-surface truncate">
            {match.lastActionText}
          </span>
          {chainEnds && (
            <span className="font-mono text-[12px] font-semibold text-light-primary tabular-nums shrink-0">
              Puntas: [{chainEnds.leftEnd}] y [{chainEnds.rightEnd}]
            </span>
          )}
        </div>

        {match.chain.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-6 gap-2">
            <DominoTile left={6} right={6} size="md" allCrimsonPips />
            <p className="font-body text-[14px] text-light-on-surface-variant">
              {match.requireDoubleSix
                ? 'Abre quien tenga el doble seis (6-6)…'
                : 'Esperando primera ficha…'}
            </p>
          </div>
        ) : (
          <div
            ref={boardScrollRef}
            className="flex-1 overflow-x-auto overflow-y-hidden flex items-center py-4 px-2"
          >
            <div className="flex items-center gap-1 mx-auto min-w-max">
              {match.chain.map((tile) => (
                <div
                  key={tile.id}
                  className={
                    tile.id === match.lastPlayedTileId
                      ? 'ring-2 ring-light-tertiary-container rounded-md scale-[1.03]'
                      : ''
                  }
                >
                  <DominoTile
                    left={tile.left}
                    right={tile.right}
                    orientation={tile.isDouble ? 'vertical' : 'horizontal'}
                    size="sm"
                    allCrimsonPips={tile.left === 6 && tile.right === 6}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {selectedTile && chainEnds && isMyTurn && (
          <div className="bg-light-tertiary-container border-2 border-light-secondary rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2">
            <span className="font-label text-[14px] font-bold text-light-on-tertiary-container">
              ¿En qué punta colocas {selectedTile.a}-{selectedTile.b}?
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  playTileClack(soundEnabled);
                  setSelectedTileId(null);
                  applyMoveToFirestore(match, mySeat, selectedTile, 'left');
                }}
                className="px-4 py-2 rounded-full bg-light-secondary text-light-on-secondary font-label text-[13px] font-bold cursor-pointer"
              >
                Izquierda ({chainEnds.leftEnd})
              </button>
              <button
                type="button"
                onClick={() => {
                  playTileClack(soundEnabled);
                  setSelectedTileId(null);
                  applyMoveToFirestore(match, mySeat, selectedTile, 'right');
                }}
                className="px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-[13px] font-bold cursor-pointer"
              >
                Derecha ({chainEnds.rightEnd})
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Player Hand */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-2xl p-3 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-title text-[16px] font-bold text-light-on-surface">
              Tus fichas ({playersMap[mySeat].name})
            </span>
            <span className="font-mono text-[13px] text-light-on-surface-variant tabular-nums">
              ({myHand.length})
            </span>
          </div>

          {isMyTurn ? (
            humanHasMove ? (
              <span className="font-label text-[13px] font-bold text-light-primary">
                Tu turno ({secondsLeft}s)
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  playPassTap(soundEnabled);
                  applyPassToFirestore(match, mySeat);
                }}
                className="px-4 py-2 rounded-full bg-light-secondary text-light-on-secondary font-label text-[14px] font-bold cursor-pointer"
              >
                Pasar turno
              </button>
            )
          ) : (
            <span className="font-body text-[13px] text-light-on-surface-variant">
              Turno de {playersMap[match.currentTurn].name}…
            </span>
          )}
        </div>

        <div className="flex items-center justify-start sm:justify-center gap-2 overflow-x-auto pb-1 pt-2 px-1">
          {myHand.map((tile) => {
            const sides = playableMap[tile.id] || [];
            const canPlay = isMyTurn && sides.length > 0;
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
                dimmed={isMyTurn && !canPlay}
                onClick={() => handleTileClick(tile)}
                ariaLabel={`Jugar ficha ${tile.a}-${tile.b}`}
              />
            );
          })}
        </div>
      </section>

      {/* Abandon confirmation dialog */}
      {confirmAbandon && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-30 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="max-w-sm w-full bg-light-surface-container-lowest border-2 border-light-secondary rounded-2xl p-5 flex flex-col gap-4 shadow-xl">
            <h2 className="font-headline text-[20px] font-bold text-light-on-surface">
              ¿Abandonar la partida?
            </h2>
            <p className="font-body text-[14px] text-light-on-surface-variant">
              Las partidas entre registrados se juegan al tirón y no se guardan de un día para otro. Si sales ahora, el rival gana automáticamente la mesa.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmAbandon(false)}
                className="flex-1 rounded-full bg-light-secondary text-light-on-secondary py-2.5 font-label text-[14px] font-bold cursor-pointer"
              >
                Seguir jugando
              </button>
              <button
                type="button"
                onClick={handleAbandonMatch}
                className="flex-1 rounded-full bg-light-primary text-light-on-primary py-2.5 font-label text-[14px] font-bold cursor-pointer"
              >
                Ceder victoria
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
