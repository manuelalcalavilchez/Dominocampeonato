import React, { useState } from 'react';
import { MatchResultSummary } from '../types/domino';
import { DominoTile } from './DominoTile';
import { VictoryBodegon } from './VictoryBodegon';

interface ResultsViewProps {
  result: MatchResultSummary;
  onRematch: () => void;
  onBackToLobby: () => void;
  onBackToChampionship?: () => void;
  onShowToast: (msg: string) => void;
}

export const ResultsView: React.FC<ResultsViewProps> = ({
  result,
  onRematch,
  onBackToLobby,
  onBackToChampionship,
  onShowToast,
}) => {
  const [showTileDetails, setShowTileDetails] = useState(false);

  const { config, usTotalScore, themTotalScore, winnerTeam, rounds, winningTile } = result;
  const usWon = winnerTeam === 'us';
  const lastRound = rounds[rounds.length - 1];
  const partnerName = config.players.north.name;
  const westName = config.players.west.name;
  const eastName = config.players.east.name;

  const usLastPts = lastRound ? lastRound.usPoints : 0;
  const themLastPts = lastRound ? lastRound.themPoints : 0;
  const lastRoundHeadlinePts = usWon ? usLastPts : themLastPts;

  const handleRematch = () => {
    onShowToast(`Preparando revancha con ${partnerName}, ${westName} y ${eastName}...`);
    onRematch();
  };

  const handleShareWhatsApp = async () => {
    const shareText = [
      `🏆 Juan, el rey del dominó · Mesa ${config.roomCode} (2 vs 2)`,
      usWon
        ? `¡Victoria de pareja! Tú y ${partnerName} ganaron en ${rounds.length} rondas.`
        : `${westName} y ${eastName} ganaron en ${rounds.length} rondas.`,
      `Marcador final: Nosotros ${usTotalScore} pts · Rivales ${themTotalScore} pts`,
      ...rounds.map(
        (r) =>
          `Ronda ${r.roundNumber}: Nosotros ${r.usPoints > 0 ? `+${r.usPoints}` : '0'} · Rivales ${
            r.themPoints > 0 ? `+${r.themPoints}` : '0'
          }`
      ),
    ].join('\n');

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareText);
      }
      onShowToast(
        `Resultado ${usTotalScore} a ${themTotalScore} copiado para WhatsApp`
      );
    } catch {
      onShowToast(`Compartiendo victoria ${usTotalScore} a ${themTotalScore} por WhatsApp`);
    }
  };

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(
    `🏆 Juan, el rey del dominó (${config.roomCode}): Nosotros ${usTotalScore} - ${themTotalScore} Rivales en ${rounds.length} rondas.`
  )}`;

  return (
    <main className="flex-1 w-full max-w-md lg:max-w-4xl mx-auto px-4 py-4 lg:py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column on Desktop: Victory Banner + Final Pair Score Cards + Actions */}
        <div className="lg:col-span-6 flex flex-col gap-6">
          {/* Victory Banner */}
          <section
            aria-labelledby="victory-title"
            className="bg-light-tertiary-container border-2 border-light-secondary rounded-2xl p-4 flex items-center justify-between gap-4 shadow-sm"
          >
            <div className="flex flex-col gap-1">
              <span className="inline-flex items-center gap-1 font-label text-[14px] leading-[20px] font-bold text-light-on-tertiary-container">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  emoji_events
                </span>
                Meta alcanzada ({config.targetScore} pts)
              </span>
              <h1
                id="victory-title"
                className="font-headline text-[26px] leading-[32px] tracking-[-0.1px] font-bold text-light-on-tertiary-container text-balance"
              >
                {usWon ? '¡Victoria de pareja!' : '¡Victoria de rivales!'}
              </h1>
              <p className="font-body text-[16px] leading-[24px] text-light-on-tertiary-container">
                {usWon
                  ? `Tú y ${partnerName} ganaron en ${rounds.length} ${
                      rounds.length === 1 ? 'ronda' : 'rondas'
                    }.`
                  : `${westName} y ${eastName} ganaron en ${rounds.length} ${
                      rounds.length === 1 ? 'ronda' : 'rondas'
                    }.`}
              </p>
            </div>

            {/* Victory Bodegón Symbol (Jamón, quesos y aceite de oliva) */}
            <VictoryBodegon size="lg" />
          </section>

          {/* Official Championship Points Notice if match was part of a tournament */}
          {result.championshipContext && (
            <section className="bg-light-surface-container-lowest border-2 border-light-primary rounded-2xl p-3.5 flex items-center justify-between gap-3">
              <div className="flex flex-col">
                <span className="font-label text-[12px] font-bold text-light-primary">
                  {result.championshipContext.championshipName} · Mesa{' '}
                  {result.championshipContext.tableNumber}
                </span>
                <span className="font-body text-[14px] font-bold text-light-on-surface">
                  Acta oficial de campeonato registrada
                </span>
              </div>
              <span className="font-mono text-[16px] font-bold text-light-primary tabular-nums shrink-0">
                +{result.earnedChampionshipPoints ?? 0} pts
              </span>
            </section>
          )}

          {/* Final Pair Score Cards */}
          <section aria-label="Marcador final" className="grid grid-cols-2 gap-2 items-stretch">
            <article
              className={`h-full bg-light-surface-container-lowest rounded-2xl p-4 flex flex-col justify-between gap-2 ${
                usWon
                  ? 'border-2 border-light-primary shadow-sm'
                  : 'border border-light-outline-variant'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-title text-[18px] leading-[24px] font-bold text-light-on-surface">
                  Nosotros
                </span>
                {usWon && (
                  <span className="font-label text-[12px] leading-[16px] font-bold bg-light-primary text-light-on-primary px-2 py-0.5 rounded-full whitespace-nowrap">
                    Ganadores
                  </span>
                )}
              </div>
              <div className="flex items-baseline gap-1">
                <span
                  className={`font-headline text-[30px] leading-[38px] tracking-[-0.2px] font-extrabold tabular-nums ${
                    usWon ? 'text-light-primary' : 'text-light-on-surface'
                  }`}
                >
                  {usTotalScore}
                </span>
                <span className="font-body text-[14px] leading-[20px] text-light-on-surface-variant">
                  pts
                </span>
              </div>
              <p className="font-body text-[14px] leading-[20px] text-light-on-surface-variant">
                Tú + {partnerName}
                {usLastPts > 0 ? ` (+${usLastPts} última)` : ''}
              </p>
            </article>

            <article
              className={`h-full bg-light-surface-container-lowest rounded-2xl p-4 flex flex-col justify-between gap-2 ${
                !usWon
                  ? 'border-2 border-light-primary shadow-sm'
                  : 'border border-light-outline-variant'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-title text-[18px] leading-[24px] font-bold text-light-on-surface">
                  Rivales
                </span>
                {!usWon && (
                  <span className="font-label text-[12px] leading-[16px] font-bold bg-light-primary text-light-on-primary px-2 py-0.5 rounded-full whitespace-nowrap">
                    Ganadores
                  </span>
                )}
              </div>
              <div className="flex items-baseline gap-1">
                <span
                  className={`font-headline text-[30px] leading-[38px] tracking-[-0.2px] font-extrabold tabular-nums ${
                    !usWon ? 'text-light-primary' : 'text-light-on-surface'
                  }`}
                >
                  {themTotalScore}
                </span>
                <span className="font-body text-[14px] leading-[20px] text-light-on-surface-variant">
                  pts
                </span>
              </div>
              <p className="font-body text-[14px] leading-[20px] text-light-on-surface-variant">
                {westName} + {eastName}
                {themLastPts > 0 && !usWon ? ` (+${themLastPts} última)` : ''}
              </p>
            </article>
          </section>

          {/* Actions (visible below summary on mobile, anchored cleanly in left column on desktop) */}
          <section aria-label="Acciones finales" className="hidden lg:flex flex-col gap-2">
            <button
              id="btn-rematch-desktop"
              type="button"
              onClick={handleRematch}
              className="w-full inline-flex items-center justify-center gap-2 bg-light-primary text-light-on-primary rounded-full px-6 py-3.5 transition-transform duration-100 ease-out hover:bg-light-primary-container active:scale-95 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                replay
              </span>
              <span className="font-label text-[16px] leading-[22px] font-bold">
                Jugar revancha
              </span>
            </button>

            <div className="grid grid-cols-1 gap-2">
              <button
                id="btn-share-wa-desktop"
                type="button"
                onClick={handleShareWhatsApp}
                className="w-full inline-flex items-center justify-center gap-2 bg-success text-on-success rounded-full px-6 py-3.5 transition-transform duration-100 ease-out hover:opacity-95 active:scale-95 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  chat
                </span>
                <span className="font-label text-[16px] leading-[22px] font-bold">
                  Compartir por WhatsApp
                </span>
              </button>
            </div>

            {onBackToChampionship && result.championshipContext && (
              <button
                type="button"
                onClick={onBackToChampionship}
                className="w-full inline-flex items-center justify-center gap-2 bg-light-tertiary-container border-2 border-light-secondary text-light-on-tertiary-container rounded-full px-6 py-3.5 transition-transform duration-100 ease-out active:scale-95 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  emoji_events
                </span>
                <span className="font-label text-[16px] leading-[22px] font-bold">
                  Volver al campeonato
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onBackToLobby}
              className="w-full inline-flex items-center justify-center gap-2 bg-light-secondary text-light-on-secondary rounded-full px-6 py-3.5 transition-transform duration-100 ease-out hover:opacity-90 active:scale-95 cursor-pointer"
            >
              <span className="font-label text-[16px] leading-[22px] font-bold">
                Volver al lobby
              </span>
            </button>
          </section>
        </div>

        {/* Right Column: Last Round Breakdown + Round by Round Summary */}
        <div className="lg:col-span-6 flex flex-col gap-6">
          {/* Last Round Breakdown */}
          {lastRound && (
            <section
              aria-labelledby="section-breakdown"
              className="bg-light-surface-container-lowest border border-light-outline-variant rounded-2xl p-4 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="section-breakdown"
                  className="font-title text-[20px] leading-[26px] font-bold text-light-on-surface"
                >
                  Última ronda
                </h2>
                <div className="flex items-center gap-3">
                  {lastRound.losingPairBreakdown.some((b) => b.remainingTiles.length > 0) && (
                    <button
                      type="button"
                      onClick={() => setShowTileDetails((prev) => !prev)}
                      className="font-label text-[12px] font-bold text-light-on-surface-variant hover:text-light-primary underline underline-offset-2 cursor-pointer"
                    >
                      {showTileDetails ? 'Ocultar fichas' : 'Ver fichas'}
                    </button>
                  )}
                  <span className="font-mono text-[18px] leading-[24px] font-semibold text-light-primary tabular-nums">
                    +{lastRoundHeadlinePts} pts
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                {lastRound.losingPairBreakdown.map((playerBreak) => (
                  <div
                    key={playerBreak.seat}
                    className="bg-light-surface-container-low rounded-xl px-3 py-2 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-body text-[16px] leading-[24px] text-light-on-surface">
                        Fichas de {playerBreak.name}
                      </span>
                      <span className="font-mono text-[18px] leading-[24px] font-semibold text-light-on-surface tabular-nums">
                        {playerBreak.pips} pts
                      </span>
                    </div>
                    {showTileDetails && playerBreak.remainingTiles.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-light-outline-variant">
                        {playerBreak.remainingTiles.map((tile) => (
                          <DominoTile
                            key={tile.id}
                            left={tile.a}
                            right={tile.b}
                            size="xs"
                            orientation="vertical"
                          />
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Round by Round Summary */}
          <section
            aria-labelledby="section-rounds"
            className="bg-light-surface-container-lowest border border-light-outline-variant rounded-2xl p-4 flex flex-col gap-2"
          >
            <h2
              id="section-rounds"
              className="font-title text-[20px] leading-[26px] font-bold text-light-on-surface"
            >
              Resumen por rondas
            </h2>
            <div className="flex flex-col gap-1">
              {rounds.map((round, index) => {
                const isLastRow = index === rounds.length - 1;
                return (
                  <div
                    key={round.roundNumber}
                    className={`flex items-center justify-between py-1.5 ${
                      !isLastRow ? 'border-b border-light-outline-variant' : ''
                    }`}
                  >
                    <span
                      className={`font-label text-[14px] leading-[20px] font-bold ${
                        isLastRow ? 'text-light-primary' : 'text-light-on-surface-variant'
                      }`}
                    >
                      Ronda {round.roundNumber}
                    </span>
                    <span
                      className={`font-mono text-[14px] leading-[20px] font-semibold tabular-nums ${
                        isLastRow ? 'text-light-primary' : 'text-light-on-surface'
                      }`}
                    >
                      Nosotros {round.usPoints > 0 ? `+${round.usPoints}` : '0'} · Rivales{' '}
                      {round.themPoints > 0 ? `+${round.themPoints}` : '0'}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Mobile Actions (matches exact Stitch bottom stack) */}
          <section aria-label="Acciones finales" className="flex lg:hidden flex-col gap-2 pb-4">
            <button
              id="btn-rematch"
              type="button"
              onClick={handleRematch}
              className="w-full inline-flex items-center justify-center gap-2 bg-light-primary text-light-on-primary rounded-full px-6 py-3.5 transition-transform duration-100 ease-out hover:bg-light-primary-container active:scale-95 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                replay
              </span>
              <span className="font-label text-[16px] leading-[22px] font-bold">
                Jugar revancha
              </span>
            </button>

            <button
              id="btn-share-wa"
              type="button"
              onClick={handleShareWhatsApp}
              className="w-full inline-flex items-center justify-center gap-2 bg-success text-on-success rounded-full px-6 py-3.5 transition-transform duration-100 ease-out hover:opacity-95 active:scale-95 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                chat
              </span>
              <span className="font-label text-[16px] leading-[22px] font-bold">
                Compartir por WhatsApp
              </span>
            </button>

            {onBackToChampionship && result.championshipContext && (
              <button
                type="button"
                onClick={onBackToChampionship}
                className="w-full inline-flex items-center justify-center gap-2 bg-light-tertiary-container border-2 border-light-secondary text-light-on-tertiary-container rounded-full px-6 py-3.5 transition-transform duration-100 ease-out active:scale-95 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  emoji_events
                </span>
                <span className="font-label text-[16px] leading-[22px] font-bold">
                  Volver al campeonato
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onBackToLobby}
              className="w-full inline-flex items-center justify-center gap-2 bg-light-secondary text-light-on-secondary rounded-full px-6 py-3.5 transition-transform duration-100 ease-out hover:opacity-90 active:scale-95 cursor-pointer"
            >
              <span className="font-label text-[16px] leading-[22px] font-bold">
                Volver al lobby
              </span>
            </button>
          </section>

          {/* Direct WhatsApp web link helper */}
          <div className="text-center pb-2">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-body text-[13px] text-light-on-surface-variant hover:text-light-primary underline underline-offset-2"
            >
              Abrir enlace directo de WhatsApp
            </a>
          </div>
        </div>
      </div>
    </main>
  );
};
