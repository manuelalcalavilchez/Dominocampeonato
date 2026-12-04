import React, { useState } from 'react';
import { MatchConfig, MatchResultSummary, PlayerProfile } from '../types/domino';
import { EmbellishedPlayerName, PlayerAvatarEmblem } from './PlayerEmblem';
import { VictoryBodegon } from './VictoryBodegon';

interface LobbyViewProps {
  config: MatchConfig;
  lastMatchResult: MatchResultSummary | null;
  playerProfile: PlayerProfile | null;
  isAdmin: boolean;
  onStartMatch: (config: MatchConfig) => void;
  onOpenChampionships: () => void;
  onOpenAdmin: () => void;
  onViewSampleResults: () => void;
  onViewLastResults: () => void;
}

const TARGET_OPTIONS = [100, 150, 200];

export const LobbyView: React.FC<LobbyViewProps> = ({
  config,
  lastMatchResult,
  playerProfile,
  isAdmin,
  onStartMatch,
  onOpenChampionships,
  onOpenAdmin,
  onViewSampleResults,
  onViewLastResults,
}) => {
  const [roomCode, setRoomCode] = useState(config.roomCode);
  const [targetScore, setTargetScore] = useState(config.targetScore);
  const [partnerName, setPartnerName] = useState(config.players.north.name);
  const [rivalWestName, setRivalWestName] = useState(config.players.west.name);
  const [rivalEastName, setRivalEastName] = useState(config.players.east.name);

  const handleGenerateCode = () => {
    const num = Math.floor(100 + Math.random() * 900);
    setRoomCode(`DOM-${num}`);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanRoom = roomCode.trim().toUpperCase() || 'DOM-482';
    onStartMatch({
      roomCode: cleanRoom,
      targetScore,
      players: {
        south: {
          seat: 'south',
          name: playerProfile?.displayName || 'Tú',
          team: 'us',
          isHuman: true,
        },
        north: {
          seat: 'north',
          name: partnerName.trim() || 'Rosa',
          team: 'us',
          isHuman: false,
        },
        west: {
          seat: 'west',
          name: rivalWestName.trim() || 'Carlos',
          team: 'them',
          isHuman: false,
        },
        east: {
          seat: 'east',
          name: rivalEastName.trim() || 'Luis',
          team: 'them',
          isHuman: false,
        },
      },
    });
  };

  return (
    <main className="flex-1 w-full max-w-md lg:max-w-5xl mx-auto px-4 py-4 lg:py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Hero Banner + Championships Entry + Recent Match */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          <section
            aria-labelledby="lobby-hero-title"
            className="bg-light-tertiary-container border-2 border-light-secondary rounded-2xl p-5 flex items-center justify-between gap-4 shadow-sm"
          >
            <div className="flex flex-col gap-1.5 min-w-0">
              <span className="inline-flex items-center gap-1.5 font-label text-[14px] leading-[20px] font-bold text-light-on-tertiary-container">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  casino
                </span>
                Dominó por parejas · 2 vs 2
              </span>
              <h1
                id="lobby-hero-title"
                className="font-headline text-[26px] leading-[32px] font-extrabold text-light-on-tertiary-container text-balance"
              >
                Juan, el rey del dominó
              </h1>
              <p className="font-body text-[15px] leading-[22px] text-light-on-tertiary-container">
                Juega mesas libres sin registro o compite en campeonatos por el bodegón de victoria.
              </p>
            </div>
            <VictoryBodegon size="md" />
          </section>

          {/* Multi-table Championships Gate Card */}
          <section
            aria-labelledby="section-championships"
            className="bg-light-surface-container-lowest border-2 border-light-secondary rounded-2xl p-4 flex flex-col gap-3 shadow-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <h2
                id="section-championships"
                className="font-title text-[18px] leading-[24px] font-bold text-light-on-surface"
              >
                Campeonatos de varias mesas
              </h2>
              <span className="font-label text-[12px] font-bold text-light-primary">
                {playerProfile ? 'Registrado' : 'Requiere alta'}
              </span>
            </div>

            {playerProfile ? (
              <div className="bg-light-surface-container-low rounded-xl p-3 flex items-center gap-3">
                <PlayerAvatarEmblem
                  displayName={playerProfile.displayName}
                  avatarSeed={playerProfile.avatarSeed}
                  points={playerProfile.championshipPoints}
                  size="sm"
                />
                <EmbellishedPlayerName
                  displayName={playerProfile.displayName}
                  points={playerProfile.championshipPoints}
                />
              </div>
            ) : (
              <p className="font-body text-[14px] leading-[20px] text-light-on-surface-variant">
                Para torneos de muchas mesas necesitas registrarte con las credenciales del móvil y escoger tu nombre. Tu avatar y nombre se embellecen al puntuar.
              </p>
            )}

            <button
              type="button"
              onClick={onOpenChampionships}
              className="w-full inline-flex items-center justify-center gap-2 bg-light-primary text-light-on-primary rounded-full px-5 py-3 font-label text-[15px] font-bold transition-transform duration-100 hover:bg-light-primary-container active:scale-95 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                emoji_events
              </span>
              <span>
                {playerProfile ? 'Entrar a Campeonatos' : 'Registrarme y ver Campeonatos'}
              </span>
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="w-full inline-flex items-center justify-center gap-2 bg-light-tertiary-container border-2 border-light-secondary text-light-on-tertiary-container rounded-full px-5 py-2.5 font-label text-[14px] font-bold transition-transform duration-100 active:scale-95 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  admin_panel_settings
                </span>
                <span>Control del Administrador Principal</span>
              </button>
            )}
          </section>

          {/* Previous / Sample Match Preview Card */}
          <section
            aria-labelledby="section-acta"
            className="bg-light-surface-container-lowest border border-light-outline-variant rounded-2xl p-4 flex flex-col gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h2
                id="section-acta"
                className="font-title text-[18px] leading-[24px] font-bold text-light-on-surface"
              >
                Acta reciente
              </h2>
              <span className="font-mono text-[13px] font-semibold text-light-primary tabular-nums">
                {lastMatchResult ? lastMatchResult.config.roomCode : 'DOM-482'}
              </span>
            </div>

            {lastMatchResult ? (
              <div className="flex flex-col gap-3">
                <div className="bg-light-surface-container-low rounded-xl px-3 py-2.5 flex items-center justify-between">
                  <span className="font-body text-[15px] text-light-on-surface">
                    {lastMatchResult.winnerTeam === 'us' ? 'Victoria de Nosotros' : 'Victoria de Rivales'}
                  </span>
                  <span className="font-mono text-[16px] font-semibold text-light-primary tabular-nums">
                    {lastMatchResult.usTotalScore} – {lastMatchResult.themTotalScore}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onViewLastResults}
                  className="w-full inline-flex items-center justify-center gap-2 bg-light-secondary text-light-on-secondary rounded-full px-5 py-3 font-label text-[15px] font-bold transition-transform duration-100 hover:opacity-90 active:scale-95 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    scoreboard
                  </span>
                  <span>Ver resultados de tu partida</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <p className="font-body text-[14px] leading-[20px] text-light-on-surface-variant">
                  Consulta la pizarra final de la mesa DOM-482 (Tú + Rosa 215 vs Carlos + Luis 148).
                </p>
                <button
                  type="button"
                  onClick={onViewSampleResults}
                  className="w-full inline-flex items-center justify-center gap-2 bg-light-secondary text-light-on-secondary rounded-full px-5 py-3 font-label text-[15px] font-bold transition-transform duration-100 hover:opacity-90 active:scale-95 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    scoreboard
                  </span>
                  <span>Ver Puntuación y Resultados</span>
                </button>
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Free Table Creation Form (No Registration Required) */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-2xl p-5 flex flex-col gap-5"
        >
          <div className="flex items-center justify-between gap-2 border-b border-light-outline-variant pb-3">
            <div>
              <span className="font-label text-[12px] font-bold text-success">
                Juego libre · Sin necesidad de alta
              </span>
              <h2 className="font-headline text-[22px] leading-[28px] font-bold text-light-on-surface">
                Crear mesa libre 2 vs 2
              </h2>
              <p className="font-body text-[14px] text-light-on-surface-variant">
                Configura la meta de puntos y empieza a jugar al instante
              </p>
            </div>
            <span className="font-mono text-[14px] font-semibold text-light-primary tabular-nums">
              {roomCode}
            </span>
          </div>

          {/* Room Code & Target Score */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="room-code"
                className="font-label text-[14px] font-bold text-light-on-surface"
              >
                Código de mesa
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="room-code"
                  type="text"
                  maxLength={10}
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                  className="w-full h-11 px-3 rounded-xl bg-light-surface-container-low border border-light-outline-variant font-mono text-[15px] font-semibold text-light-on-surface focus:outline-2 focus:outline-light-primary"
                />
                <button
                  type="button"
                  onClick={handleGenerateCode}
                  aria-label="Generar nuevo código de mesa"
                  className="inline-flex items-center justify-center w-11 h-11 shrink-0 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-high transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    shuffle
                  </span>
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="font-label text-[14px] font-bold text-light-on-surface">
                Meta de victoria
              </span>
              <div
                role="group"
                aria-label="Meta de victoria"
                className="grid grid-cols-3 gap-1.5 p-1 bg-light-surface-container-low border border-light-outline-variant rounded-xl h-11"
              >
                {TARGET_OPTIONS.map((pts) => {
                  const active = targetScore === pts;
                  return (
                    <button
                      key={pts}
                      type="button"
                      onClick={() => setTargetScore(pts)}
                      aria-pressed={active}
                      className={`rounded-lg font-mono text-[14px] font-semibold tabular-nums transition-colors cursor-pointer ${
                        active
                          ? 'bg-light-secondary text-light-on-secondary shadow-xs'
                          : 'text-light-on-surface-variant hover:text-light-on-surface'
                      }`}
                    >
                      {pts}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Pairs Configuration */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Nosotros */}
            <div className="bg-light-surface-container-low border border-light-primary rounded-xl p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="font-title text-[16px] font-bold text-light-on-surface">
                  Nosotros
                </span>
                <span className="font-label text-[12px] font-bold text-light-primary">
                  Tu pareja
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-bold text-light-on-surface-variant">
                  Asiento Sur (Humano)
                </span>
                <div className="h-10 px-3 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant flex items-center font-body text-[15px] font-bold text-light-on-surface">
                  {playerProfile?.displayName || 'Tú'}
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="partner-name"
                  className="font-label text-[12px] font-bold text-light-on-surface-variant"
                >
                  Asiento Norte (Compañera)
                </label>
                <input
                  id="partner-name"
                  type="text"
                  maxLength={16}
                  value={partnerName}
                  onChange={(e) => setPartnerName(e.target.value)}
                  className="h-10 px-3 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant font-body text-[15px] text-light-on-surface focus:outline-2 focus:outline-light-primary"
                />
              </div>
            </div>

            {/* Rivales */}
            <div className="bg-light-surface-container-low border border-light-outline-variant rounded-xl p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="font-title text-[16px] font-bold text-light-on-surface">
                  Rivales
                </span>
                <span className="font-label text-[12px] font-bold text-light-on-surface-variant">
                  Mesa IA
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="rival-west"
                  className="font-label text-[12px] font-bold text-light-on-surface-variant"
                >
                  Asiento Oeste
                </label>
                <input
                  id="rival-west"
                  type="text"
                  maxLength={16}
                  value={rivalWestName}
                  onChange={(e) => setRivalWestName(e.target.value)}
                  className="h-10 px-3 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant font-body text-[15px] text-light-on-surface focus:outline-2 focus:outline-light-primary"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="rival-east"
                  className="font-label text-[12px] font-bold text-light-on-surface-variant"
                >
                  Asiento Este
                </label>
                <input
                  id="rival-east"
                  type="text"
                  maxLength={16}
                  value={rivalEastName}
                  onChange={(e) => setRivalEastName(e.target.value)}
                  className="h-10 px-3 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant font-body text-[15px] text-light-on-surface focus:outline-2 focus:outline-light-primary"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 bg-light-secondary text-light-on-secondary rounded-full px-6 py-3.5 font-label text-[16px] font-bold transition-transform duration-100 hover:opacity-90 active:scale-95 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
              play_arrow
            </span>
            <span>Jugar mesa libre ({targetScore} pts)</span>
          </button>

          {/* Compact Rules Footer inside Form */}
          <div className="border-t border-light-outline-variant pt-3 flex flex-col gap-1 font-body text-[13px] text-light-on-surface-variant">
            <span>
              <strong>01.</strong> La primera ronda abre con el doble seis (6-6).
            </span>
            <span>
              <strong>02.</strong> En campeonato, victoria en mesa suma +2 pts (+3 pts por zapatero) y mejora tu emblema y nombre.
            </span>
          </div>
        </form>
      </div>
    </main>
  );
};
