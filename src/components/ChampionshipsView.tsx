import React, { useEffect, useState } from 'react';
import { User, signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import {
  AvatarSeed,
  Challenge,
  Championship,
  ChampionshipEntry,
  ChampionshipTableResult,
  PlayerProfile,
  SuspendedPlayer,
} from '../types/domino';
import {
  AVATAR_SEED_LABELS,
  getPlayerRankTier,
  RANK_TIERS,
} from '../utils/championshipRanks';
import { EmbellishedPlayerName, PlayerAvatarEmblem } from './PlayerEmblem';

interface ChampionshipsViewProps {
  user: User | null;
  authReady: boolean;
  playerProfile: PlayerProfile | null;
  isAdmin: boolean;
  suspendedInfo: SuspendedPlayer | null;
  sentChallenges: Challenge[];
  receivedChallenges: Challenge[];
  onSendChallenge: (target: PlayerProfile, targetScore: number) => Promise<void>;
  onAcceptChallenge: (challenge: Challenge) => Promise<void>;
  onDeclineChallenge: (challenge: Challenge) => Promise<void>;
  onCancelChallenge: (challenge: Challenge) => Promise<void>;
  onOpenAdmin: () => void;
  onStartChampionshipTable: (
    championship: Championship,
    entry: ChampionshipEntry
  ) => void;
  onBackToFreePlay: () => void;
  onShowToast: (msg: string) => void;
}

const AVATAR_OPTIONS: AvatarSeed[] = ['olive', 'jamon', 'cheese', 'domino', 'crown'];

export const ChampionshipsView: React.FC<ChampionshipsViewProps> = ({
  user,
  authReady,
  playerProfile,
  isAdmin,
  suspendedInfo,
  sentChallenges,
  receivedChallenges,
  onSendChallenge,
  onAcceptChallenge,
  onDeclineChallenge,
  onCancelChallenge,
  onOpenAdmin,
  onStartChampionshipTable,
  onBackToFreePlay,
  onShowToast,
}) => {
  const [challengeTargetScore, setChallengeTargetScore] = useState<number>(100);
  // Registration / Profile edit form state
  const [chosenName, setChosenName] = useState(playerProfile?.displayName || '');
  const [mobileLabel, setMobileLabel] = useState('');
  const [avatarSeed, setAvatarSeed] = useState<AvatarSeed>(playerProfile?.avatarSeed || 'domino');
  const [editingProfile, setEditingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  // Championships & Hall of Fame lists
  const [championships, setChampionships] = useState<Championship[]>([]);
  const [hallOfFame, setHallOfFame] = useState<PlayerProfile[]>([]);
  const [selectedChampId, setSelectedChampId] = useState<string | null>(null);
  const [entries, setEntries] = useState<ChampionshipEntry[]>([]);
  const [tableResults, setTableResults] = useState<ChampionshipTableResult[]>([]);

  // Create Championship form
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newChampName, setNewChampName] = useState('Copa Juan el Rey');
  const [tablesCount, setTablesCount] = useState(4);
  const [targetScorePerTable, setTargetScorePerTable] = useState(100);
  const [totalRounds, setTotalRounds] = useState(3);
  const [creatingChamp, setCreatingChamp] = useState(false);

  // Rank preview toggle
  const [showRankGuide, setShowRankGuide] = useState(false);

  useEffect(() => {
    if (playerProfile) {
      setChosenName(playerProfile.displayName);
      setAvatarSeed(playerProfile.avatarSeed);
    } else if (user?.displayName && !chosenName) {
      setChosenName(user.displayName.slice(0, 20));
    }
  }, [playerProfile, user, chosenName]);

  // Subscribe to Championships and Hall of Fame when verified user is signed in
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      setChampionships([]);
      setHallOfFame([]);
      return;
    }

    const champsPath = 'championships';
    const champsQuery = query(
      collection(db, champsPath),
      where('status', 'in', ['open', 'in_progress', 'finished'])
    );

    const unsubChamps = onSnapshot(
      champsQuery,
      (snap) => {
        const list: Championship[] = [];
        snap.forEach((docSnap) => {
          list.push(docSnap.data() as Championship);
        });
        list.sort((a, b) => b.id.localeCompare(a.id));
        setChampionships(list);
        if (!selectedChampId && list.length > 0) {
          setSelectedChampId(list[0].id);
        }
      },
      (error) => handleFirestoreError(error, OperationType.LIST, champsPath)
    );

    const playersPath = 'players';
    const hofQuery = query(
      collection(db, playersPath),
      where('championshipPoints', '>=', 0),
      orderBy('championshipPoints', 'desc')
    );

    const unsubHof = onSnapshot(
      hofQuery,
      (snap) => {
        const list: PlayerProfile[] = [];
        snap.forEach((docSnap) => {
          list.push(docSnap.data() as PlayerProfile);
        });
        setHallOfFame(list.slice(0, 12));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, playersPath)
    );

    return () => {
      unsubChamps();
      unsubHof();
    };
  }, [authReady, user, selectedChampId]);

  // Subscribe to selected championship's entries & tableResults
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || !selectedChampId) {
      setEntries([]);
      setTableResults([]);
      return;
    }

    const entriesPath = `championships/${selectedChampId}/entries`;
    const entriesQuery = query(
      collection(db, entriesPath),
      where('tournamentPoints', '>=', 0),
      orderBy('tournamentPoints', 'desc')
    );

    const unsubEntries = onSnapshot(
      entriesQuery,
      (snap) => {
        const list: ChampionshipEntry[] = [];
        snap.forEach((d) => list.push(d.data() as ChampionshipEntry));
        list.sort((a, b) => {
          if (b.tournamentPoints !== a.tournamentPoints) {
            return b.tournamentPoints - a.tournamentPoints;
          }
          if (b.pointsDiff !== a.pointsDiff) {
            return b.pointsDiff - a.pointsDiff;
          }
          return b.matchesWon - a.matchesWon;
        });
        setEntries(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, entriesPath)
    );

    const resultsPath = `championships/${selectedChampId}/tableResults`;
    const resultsQuery = query(
      collection(db, resultsPath),
      where('championshipId', '==', selectedChampId)
    );

    const unsubResults = onSnapshot(
      resultsQuery,
      (snap) => {
        const list: ChampionshipTableResult[] = [];
        snap.forEach((d) => list.push(d.data() as ChampionshipTableResult));
        list.sort((a, b) => a.tableNumber - b.tableNumber);
        setTableResults(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, resultsPath)
    );

    return () => {
      unsubEntries();
      unsubResults();
    };
  }, [authReady, user, selectedChampId]);

  const handleSignInWithGoogle = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      onShowToast('Credenciales del móvil vinculadas');
    } catch (error) {
      console.error(error);
      onShowToast('No se pudo completar el inicio de sesión');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setSelectedChampId(null);
    onShowToast('Sesión cerrada');
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const trimmedName = chosenName.trim().slice(0, 24);
    if (trimmedName.length < 2) {
      onShowToast('El nombre debe tener al menos 2 letras');
      return;
    }

    setSavingProfile(true);
    try {
      const batch = writeBatch(db);
      const playerRef = doc(db, 'players', user.uid);
      const privateRef = doc(db, 'playersPrivate', user.uid);

      if (!playerProfile) {
        batch.set(playerRef, {
          uid: user.uid,
          displayName: trimmedName,
          avatarSeed,
          championshipPoints: 0,
          matchesPlayed: 0,
          matchesWon: 0,
          pointsDifference: 0,
          totalDominoPips: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.update(playerRef, {
          displayName: trimmedName,
          avatarSeed,
          updatedAt: serverTimestamp(),
        });
      }

      batch.set(
        privateRef,
        {
          uid: user.uid,
          email: (user.email || '').slice(0, 120),
          mobileLabel: mobileLabel.trim().slice(0, 32),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      await batch.commit();
      setEditingProfile(false);
      onShowToast(
        playerProfile ? 'Perfil de jugador actualizado' : `¡Bienvenido al campeonato, ${trimmedName}!`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `players/${user.uid}`);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCreateChampionship = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !playerProfile) return;
    const cleanName = newChampName.trim().slice(0, 48);
    if (cleanName.length < 3) {
      onShowToast('El nombre del campeonato necesita al menos 3 caracteres');
      return;
    }

    setCreatingChamp(true);
    const champId = `camp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    try {
      const batch = writeBatch(db);
      const champRef = doc(db, 'championships', champId);
      const entryRef = doc(db, `championships/${champId}/entries`, user.uid);

      batch.set(champRef, {
        id: champId,
        name: cleanName,
        ownerUid: user.uid,
        ownerName: playerProfile.displayName,
        tablesCount,
        targetScorePerTable,
        currentRound: 1,
        totalRounds,
        status: 'in_progress',
        participantCount: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(entryRef, {
        uid: user.uid,
        displayName: playerProfile.displayName,
        avatarSeed: playerProfile.avatarSeed,
        tableNumber: 1,
        tournamentPoints: 0,
        pointsDiff: 0,
        matchesPlayed: 0,
        matchesWon: 0,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      setSelectedChampId(champId);
      setShowCreateForm(false);
      onShowToast(`Campeonato "${cleanName}" creado con ${tablesCount} mesas`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `championships/${champId}`);
    } finally {
      setCreatingChamp(false);
    }
  };

  const handleJoinChampionship = async (champ: Championship) => {
    if (!user || !playerProfile) return;
    const assignedTable = ((champ.participantCount || 1) % champ.tablesCount) + 1;
    try {
      const batch = writeBatch(db);
      const entryRef = doc(db, `championships/${champ.id}/entries`, user.uid);
      const champRef = doc(db, 'championships', champ.id);

      batch.set(entryRef, {
        uid: user.uid,
        displayName: playerProfile.displayName,
        avatarSeed: playerProfile.avatarSeed,
        tableNumber: assignedTable,
        tournamentPoints: 0,
        pointsDiff: 0,
        matchesPlayed: 0,
        matchesWon: 0,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.update(champRef, {
        participantCount: champ.participantCount + 1,
        status: 'in_progress',
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      onShowToast(`Inscrito en ${champ.name} · Mesa ${assignedTable}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `championships/${champ.id}/entries/${user.uid}`);
    }
  };

  const selectedChamp = championships.find((c) => c.id === selectedChampId) || null;
  const myEntry = user ? entries.find((e) => e.uid === user.uid) || null : null;

  // Loading state
  if (!authReady) {
    return (
      <main className="flex-1 w-full max-w-md lg:max-w-5xl mx-auto px-4 py-8 flex items-center justify-center">
        <p className="font-body text-[15px] text-light-on-surface-variant">
          Verificando credenciales del campeonato…
        </p>
      </main>
    );
  }

  // Gate 1: User not signed in with mobile/Google credentials
  if (!user) {
    return (
      <main className="flex-1 w-full max-w-md lg:max-w-3xl mx-auto px-4 py-6">
        <section className="bg-light-surface-container-lowest border-2 border-light-secondary rounded-2xl p-6 flex flex-col gap-5 shadow-sm">
          <div className="bg-light-tertiary-container border-2 border-light-secondary rounded-xl p-4 flex items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <span className="font-label text-[13px] font-bold text-light-on-tertiary-container">
                Campeonatos de varias mesas
              </span>
              <h1 className="font-headline text-[24px] leading-[30px] font-extrabold text-light-on-tertiary-container text-balance">
                Registro obligatorio con tu móvil
              </h1>
            </div>
            <span className="material-symbols-outlined text-[40px] text-light-primary shrink-0" aria-hidden="true">
              verified_user
            </span>
          </div>

          <div className="flex flex-col gap-2 font-body text-[15px] leading-[22px] text-light-on-surface-variant">
            <p>
              Las <strong>mesas libres 2 vs 2</strong> se pueden jugar sin darte de alta.
            </p>
            <p>
              Para competir en <strong>campeonatos oficiales de muchas mesas</strong>, vincula las credenciales de tu móvil y elige tu nombre de jugador para acumular puntuación clásica y embellecer tu avatar y nombre.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={handleSignInWithGoogle}
              className="flex-1 inline-flex items-center justify-center gap-2 bg-light-primary text-light-on-primary rounded-full px-6 py-3.5 font-label text-[15px] font-bold hover:bg-light-primary-container active:scale-95 transition-transform cursor-pointer"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                smartphone
              </span>
              <span>Registrarme con credenciales del móvil</span>
            </button>

            <button
              type="button"
              onClick={onBackToFreePlay}
              className="inline-flex items-center justify-center gap-2 bg-light-secondary text-light-on-secondary rounded-full px-6 py-3.5 font-label text-[15px] font-bold hover:opacity-90 active:scale-95 transition-transform cursor-pointer"
            >
              <span>Jugar mesa libre sin alta</span>
            </button>
          </div>
        </section>
      </main>
    );
  }

  // Gate 2: Signed in, needs to choose player name & mobile label (or editing)
  if (!playerProfile || editingProfile) {
    return (
      <main className="flex-1 w-full max-w-md lg:max-w-2xl mx-auto px-4 py-6">
        <form
          onSubmit={handleSaveProfile}
          className="bg-light-surface-container-lowest border-2 border-light-secondary rounded-2xl p-6 flex flex-col gap-5 shadow-sm"
        >
          <div className="flex items-center justify-between gap-2 border-b border-light-outline-variant pb-3">
            <div>
              <h1 className="font-headline text-[22px] font-extrabold text-light-on-surface">
                {playerProfile ? 'Editar nombre y emblema' : 'Alta oficial de campeonato'}
              </h1>
              <p className="font-body text-[14px] text-light-on-surface-variant">
                Credencial vinculada: {user.email}
              </p>
            </div>
            <PlayerAvatarEmblem
              displayName={chosenName || 'Jugador'}
              avatarSeed={avatarSeed}
              points={playerProfile?.championshipPoints || 0}
              size="md"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="player-chosen-name" className="font-label text-[14px] font-bold text-light-on-surface">
              Nombre que escoges para el campeonato
            </label>
            <input
              id="player-chosen-name"
              type="text"
              required
              minLength={2}
              maxLength={24}
              placeholder="Ej. Juan el Maestro"
              value={chosenName}
              onChange={(e) => setChosenName(e.target.value)}
              className="h-11 px-3 rounded-xl bg-light-surface-container-low border border-light-outline-variant font-body text-[16px] text-light-on-surface focus:outline-2 focus:outline-light-primary"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="player-mobile-label" className="font-label text-[14px] font-bold text-light-on-surface">
              Teléfono o credencial móvil (privado, opcional)
            </label>
            <input
              id="player-mobile-label"
              type="tel"
              maxLength={32}
              placeholder="Ej. +34 600 000 000"
              value={mobileLabel}
              onChange={(e) => setMobileLabel(e.target.value)}
              className="h-11 px-3 rounded-xl bg-light-surface-container-low border border-light-outline-variant font-mono text-[15px] text-light-on-surface focus:outline-2 focus:outline-light-primary"
            />
          </div>

          <div className="flex flex-col gap-2">
            <span className="font-label text-[14px] font-bold text-light-on-surface">
              Emblema de avatar (se embellece al sumar puntos)
            </span>
            <div className="grid grid-cols-5 gap-2">
              {AVATAR_OPTIONS.map((seed) => {
                const info = AVATAR_SEED_LABELS[seed];
                const selected = avatarSeed === seed;
                return (
                  <button
                    key={seed}
                    type="button"
                    onClick={() => setAvatarSeed(seed)}
                    className={`rounded-xl py-2.5 px-1 border flex flex-col items-center gap-1 transition-colors cursor-pointer ${
                      selected
                        ? 'bg-light-tertiary-container border-2 border-light-secondary text-light-on-tertiary-container'
                        : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface-variant hover:text-light-on-surface'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                      {info.icon}
                    </span>
                    <span className="font-label text-[11px] font-bold truncate max-w-full">
                      {info.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={savingProfile}
              className="flex-1 rounded-full bg-light-primary text-light-on-primary py-3.5 px-6 font-label text-[16px] font-bold hover:bg-light-primary-container active:scale-95 transition-transform cursor-pointer disabled:opacity-60"
            >
              {savingProfile ? 'Guardando…' : 'Confirmar alta oficial'}
            </button>
            {playerProfile && (
              <button
                type="button"
                onClick={() => setEditingProfile(false)}
                className="rounded-full bg-light-secondary text-light-on-secondary py-3.5 px-5 font-label text-[15px] font-bold cursor-pointer"
              >
                Cancelar
              </button>
            )}
          </div>
        </form>
      </main>
    );
  }

  // Registered Championship Hub
  const currentRank = getPlayerRankTier(playerProfile.championshipPoints);
  const progressPct = currentRank.nextPoints
    ? Math.min(
        100,
        Math.round(
          ((playerProfile.championshipPoints - currentRank.minPoints) /
            (currentRank.nextPoints - currentRank.minPoints)) *
            100
        )
      )
    : 100;

  return (
    <main className="flex-1 w-full max-w-md lg:max-w-5xl mx-auto px-4 py-4 lg:py-6 flex flex-col gap-5">
      {suspendedInfo && (
        <section className="bg-light-error-container border-2 border-light-primary rounded-2xl p-4 flex items-center gap-3">
          <span className="material-symbols-outlined text-[24px] text-light-primary shrink-0" aria-hidden="true">
            block
          </span>
          <div className="flex flex-col">
            <span className="font-title text-[15px] font-bold text-light-on-error-container">
              Cuenta suspendida por el Administrador Principal
            </span>
            <span className="font-body text-[13px] text-light-on-error-container">
              Motivo: {suspendedInfo.reason}. Solo puedes jugar mesas libres sin registro.
            </span>
          </div>
        </section>
      )}

      {/* Player Progression & Embellished Card */}
      <section className="bg-light-surface-container-lowest border-2 border-light-secondary rounded-2xl p-4 flex flex-col gap-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <PlayerAvatarEmblem
              displayName={playerProfile.displayName}
              avatarSeed={playerProfile.avatarSeed}
              points={playerProfile.championshipPoints}
              size="lg"
            />
            <div className="flex flex-col gap-1 min-w-0">
              <EmbellishedPlayerName
                displayName={playerProfile.displayName}
                points={playerProfile.championshipPoints}
              />
              <span className="font-mono text-[13px] text-light-on-surface-variant tabular-nums">
                {playerProfile.matchesWon}/{playerProfile.matchesPlayed} mesas ganadas · Dif.{' '}
                {playerProfile.pointsDifference >= 0
                  ? `+${playerProfile.pointsDifference}`
                  : playerProfile.pointsDifference}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-[13px] font-bold cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  admin_panel_settings
                </span>
                <span>Panel Admin</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowRankGuide((v) => !v)}
              className="px-3.5 py-2 rounded-full bg-light-tertiary-container border border-light-secondary font-label text-[13px] font-bold text-light-on-tertiary-container cursor-pointer"
            >
              {showRankGuide ? 'Ocultar rangos' : 'Ver rangos'}
            </button>
            <button
              type="button"
              onClick={() => setEditingProfile(true)}
              className="px-3.5 py-2 rounded-full bg-light-surface-container-low border border-light-outline-variant font-label text-[13px] font-bold text-light-on-surface cursor-pointer"
            >
              Editar nombre
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              aria-label="Cerrar sesión"
              className="w-9 h-9 rounded-full bg-light-surface-container-low border border-light-outline-variant inline-flex items-center justify-center text-light-on-surface-variant hover:text-light-primary cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                logout
              </span>
            </button>
          </div>
        </div>

        {/* Progress toward next embellishment */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between font-label text-[12px] font-bold text-light-on-surface-variant">
            <span>Progreso de embellecimiento: {currentRank.title}</span>
            <span className="font-mono tabular-nums">
              {currentRank.nextPoints
                ? `${playerProfile.championshipPoints} / ${currentRank.nextPoints} pts`
                : 'Rango máximo alcanzado'}
            </span>
          </div>
          <div className="h-2.5 w-full bg-light-surface-container rounded-full overflow-hidden">
            <div
              className="h-full bg-light-primary transition-all duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {showRankGuide && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2 border-t border-light-outline-variant">
            {RANK_TIERS.map((tier) => (
              <div
                key={tier.tier}
                className="bg-light-surface-container-low border border-light-outline-variant rounded-xl p-3 flex items-center gap-3"
              >
                <PlayerAvatarEmblem
                  displayName={playerProfile.displayName}
                  avatarSeed={playerProfile.avatarSeed}
                  points={tier.minPoints}
                  size="sm"
                />
                <div className="flex flex-col min-w-0">
                  <EmbellishedPlayerName
                    displayName={tier.title}
                    points={tier.minPoints}
                    showRankTitle={false}
                  />
                  <span className="font-mono text-[11px] text-light-on-surface-variant">
                    Desde {tier.minPoints} pts · {tier.frameDescription}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Championships List & Creation */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-2xl p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-[19px] font-bold text-light-on-surface">
                Campeonatos activos
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateForm((v) => !v)}
                className="px-3.5 py-1.5 rounded-full bg-light-primary text-light-on-primary font-label text-[13px] font-bold cursor-pointer"
              >
                {showCreateForm ? 'Cerrar' : '+ Nuevo torneo'}
              </button>
            </div>

            {showCreateForm && (
              <form
                onSubmit={handleCreateChampionship}
                className="bg-light-surface-container-low border border-light-outline-variant rounded-xl p-3.5 flex flex-col gap-3"
              >
                <div className="flex flex-col gap-1">
                  <label htmlFor="champ-name" className="font-label text-[13px] font-bold">
                    Nombre del campeonato
                  </label>
                  <input
                    id="champ-name"
                    type="text"
                    required
                    minLength={3}
                    maxLength={48}
                    value={newChampName}
                    onChange={(e) => setNewChampName(e.target.value)}
                    className="h-10 px-3 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant font-body text-[15px]"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="flex flex-col gap-1">
                    <label htmlFor="champ-tables" className="font-label text-[12px] font-bold">
                      Mesas
                    </label>
                    <select
                      id="champ-tables"
                      value={tablesCount}
                      onChange={(e) => setTablesCount(Number(e.target.value))}
                      className="h-10 px-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant font-mono text-[14px]"
                    >
                      {[2, 4, 6, 8].map((n) => (
                        <option key={n} value={n}>
                          {n} mesas
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="champ-target" className="font-label text-[12px] font-bold">
                      Meta mesa
                    </label>
                    <select
                      id="champ-target"
                      value={targetScorePerTable}
                      onChange={(e) => setTargetScorePerTable(Number(e.target.value))}
                      className="h-10 px-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant font-mono text-[14px]"
                    >
                      {[100, 150, 200].map((pts) => (
                        <option key={pts} value={pts}>
                          {pts} pts
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="champ-rounds" className="font-label text-[12px] font-bold">
                      Rondas
                    </label>
                    <select
                      id="champ-rounds"
                      value={totalRounds}
                      onChange={(e) => setTotalRounds(Number(e.target.value))}
                      className="h-10 px-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant font-mono text-[14px]"
                    >
                      {[2, 3, 5].map((r) => (
                        <option key={r} value={r}>
                          {r} rondas
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={creatingChamp}
                  className="w-full rounded-full bg-light-secondary text-light-on-secondary py-2.5 font-label text-[14px] font-bold cursor-pointer"
                >
                  {creatingChamp ? 'Creando…' : 'Abrir campeonato multimesa'}
                </button>
              </form>
            )}

            {championships.length === 0 ? (
              <div className="bg-light-surface-container-low rounded-xl p-4 text-center flex flex-col gap-2">
                <p className="font-body text-[14px] text-light-on-surface-variant">
                  Aún no hay campeonatos abiertos. Crea el primer torneo de varias mesas arriba.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {championships.map((c) => {
                  const selected = c.id === selectedChampId;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedChampId(c.id)}
                      className={`w-full text-left rounded-xl p-3 border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-light-tertiary-container border-2 border-light-secondary'
                          : 'bg-light-surface-container-low border-light-outline-variant hover:border-light-secondary'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-title text-[16px] font-bold text-light-on-surface truncate">
                          {c.name}
                        </span>
                        <span className="font-mono text-[12px] font-semibold text-light-primary tabular-nums shrink-0">
                          {c.tablesCount} mesas
                        </span>
                      </div>
                      <span className="font-body text-[13px] text-light-on-surface-variant block">
                        Ronda {c.currentRound}/{c.totalRounds} · Meta {c.targetScorePerTable} pts · Org.{' '}
                        {c.ownerName}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Direct Challenges & Hall of Fame (Registered Players) */}
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-2xl p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-title text-[18px] font-bold text-light-on-surface">
                  Retos entre registrados
                </h2>
                <p className="font-body text-[12px] text-light-on-surface-variant">
                  En espera hasta aceptar · Se juegan al tirón
                </p>
              </div>
              <select
                aria-label="Meta de puntos del reto"
                value={challengeTargetScore}
                onChange={(e) => setChallengeTargetScore(Number(e.target.value))}
                className="h-9 px-2 rounded-lg bg-light-surface-container-low border border-light-outline-variant font-mono text-[13px] font-semibold"
              >
                {[100, 150, 200].map((pts) => (
                  <option key={pts} value={pts}>
                    {pts} pts
                  </option>
                ))}
              </select>
            </div>

            {/* Incoming Pending Challenges */}
            {receivedChallenges
              .filter((c) => c.status === 'pending')
              .map((ch) => (
                <div
                  key={ch.id}
                  className="bg-light-tertiary-container border-2 border-light-secondary rounded-xl p-3 flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-title text-[15px] font-bold text-light-on-tertiary-container">
                      Reto de {ch.challengerName}
                    </span>
                    <span className="font-mono text-[12px] font-bold text-light-primary tabular-nums">
                      {ch.targetScore} pts · Al tirón
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onAcceptChallenge(ch)}
                      className="flex-1 rounded-full bg-light-primary text-light-on-primary py-2 font-label text-[13px] font-bold cursor-pointer"
                    >
                      Aceptar y jugar
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeclineChallenge(ch)}
                      className="rounded-full bg-light-secondary text-light-on-secondary px-4 py-2 font-label text-[13px] font-bold cursor-pointer"
                    >
                      Rechazar
                    </button>
                  </div>
                </div>
              ))}

            {/* Outgoing Pending Challenges */}
            {sentChallenges
              .filter((c) => c.status === 'pending')
              .map((ch) => (
                <div
                  key={ch.id}
                  className="bg-light-surface-container-low border border-light-primary rounded-xl p-3 flex items-center justify-between gap-2"
                >
                  <div className="flex flex-col min-w-0">
                    <span className="font-title text-[14px] font-bold text-light-on-surface truncate">
                      Reto a {ch.targetName} ({ch.targetScore} pts)
                    </span>
                    <span className="font-body text-[12px] text-light-primary">
                      En espera de que acepte…
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onCancelChallenge(ch)}
                    className="px-3 py-1.5 rounded-full bg-light-surface-container-lowest border border-light-outline-variant font-label text-[12px] font-bold text-light-on-surface cursor-pointer shrink-0"
                  >
                    Cancelar
                  </button>
                </div>
              ))}

            {/* Hall of Fame / Registered Players List */}
            <h3 className="font-label text-[13px] font-bold text-light-on-surface-variant pt-1">
              Salón del Rey del Dominó
            </h3>
            {hallOfFame.length === 0 ? (
              <p className="font-body text-[14px] text-light-on-surface-variant">
                Sé el primero en puntuar en un campeonato oficial.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {hallOfFame.map((p, idx) => {
                  const isSelf = p.uid === user.uid;
                  const alreadyPending = sentChallenges.some(
                    (c) => c.targetUid === p.uid && c.status === 'pending'
                  );
                  return (
                    <div
                      key={p.uid}
                      className="bg-light-surface-container-low rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono text-[13px] font-bold text-light-on-surface-variant w-5 tabular-nums">
                          #{idx + 1}
                        </span>
                        <PlayerAvatarEmblem
                          displayName={p.displayName}
                          avatarSeed={p.avatarSeed}
                          points={p.championshipPoints}
                          size="sm"
                        />
                        <EmbellishedPlayerName
                          displayName={p.displayName}
                          points={p.championshipPoints}
                        />
                      </div>

                      {!isSelf && (
                        <button
                          type="button"
                          disabled={alreadyPending}
                          onClick={() => onSendChallenge(p, challengeTargetScore)}
                          className={`px-3 py-1.5 rounded-full font-label text-[12px] font-bold shrink-0 cursor-pointer ${
                            alreadyPending
                              ? 'bg-light-surface-container text-light-on-surface-variant cursor-not-allowed'
                              : 'bg-light-primary text-light-on-primary hover:bg-light-primary-container'
                          }`}
                        >
                          {alreadyPending ? 'En espera' : 'Retar'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Selected Championship Multi-Table View & Standings */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          {selectedChamp ? (
            <>
              <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-2xl p-4 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-light-outline-variant pb-3">
                  <div>
                    <span className="font-label text-[12px] font-bold text-light-primary">
                      Normas clásicas · Victoria +2 pts · Zapatero +3 pts
                    </span>
                    <h2 className="font-headline text-[22px] font-extrabold text-light-on-surface">
                      {selectedChamp.name}
                    </h2>
                  </div>

                  {myEntry ? (
                    <button
                      type="button"
                      onClick={() => onStartChampionshipTable(selectedChamp, myEntry)}
                      className="inline-flex items-center gap-2 rounded-full bg-light-primary text-light-on-primary px-5 py-2.5 font-label text-[15px] font-bold hover:bg-light-primary-container active:scale-95 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                        play_arrow
                      </span>
                      <span>Jugar Mesa {myEntry.tableNumber} (Ronda {selectedChamp.currentRound})</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleJoinChampionship(selectedChamp)}
                      className="inline-flex items-center gap-2 rounded-full bg-light-secondary text-light-on-secondary px-5 py-2.5 font-label text-[15px] font-bold cursor-pointer"
                    >
                      <span>Inscribirme al campeonato</span>
                    </button>
                  )}
                </div>

                {/* Multi-Table Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {Array.from({ length: selectedChamp.tablesCount }).map((_, idx) => {
                    const tableNum = idx + 1;
                    const isMyTable = myEntry?.tableNumber === tableNum;
                    const roundResult = tableResults.find(
                      (r) =>
                        r.roundNumber === selectedChamp.currentRound &&
                        r.tableNumber === tableNum
                    );

                    return (
                      <div
                        key={tableNum}
                        className={`rounded-xl p-3 border flex flex-col gap-1.5 ${
                          isMyTable
                            ? 'bg-light-tertiary-container/40 border-2 border-light-primary'
                            : 'bg-light-surface-container-low border-light-outline-variant'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-title text-[15px] font-bold text-light-on-surface">
                            Mesa {tableNum} {isMyTable ? '· Tu mesa' : ''}
                          </span>
                          <span className="font-mono text-[12px] font-semibold text-light-on-surface-variant">
                            {roundResult ? 'Cerrada' : 'En juego'}
                          </span>
                        </div>
                        {roundResult ? (
                          <div className="font-mono text-[13px] text-light-on-surface tabular-nums">
                            {roundResult.usPairLabel}: <strong>{roundResult.usScore}</strong> ·{' '}
                            {roundResult.themPairLabel}: <strong>{roundResult.themScore}</strong>
                          </div>
                        ) : (
                          <p className="font-body text-[13px] text-light-on-surface-variant">
                            {isMyTable
                              ? `Tú + Rosa vs Carlos + Luis · Meta ${selectedChamp.targetScorePerTable} pts`
                              : 'Parejas clasificatorias asignadas'}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Championship Standings */}
              <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-2xl p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-title text-[18px] font-bold text-light-on-surface">
                    Clasificación del campeonato
                  </h3>
                  <span className="font-mono text-[13px] text-light-on-surface-variant tabular-nums">
                    {entries.length} inscritos
                  </span>
                </div>

                {entries.length === 0 ? (
                  <p className="font-body text-[14px] text-light-on-surface-variant">
                    Sin inscritos todavía.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {entries.map((entry, idx) => {
                      const hofProfile = hallOfFame.find((h) => h.uid === entry.uid);
                      const emblemPts = hofProfile
                        ? hofProfile.championshipPoints
                        : entry.tournamentPoints * 10;
                      return (
                        <div
                          key={entry.uid}
                          className="bg-light-surface-container-low rounded-xl px-3 py-2.5 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="font-mono text-[14px] font-bold text-light-primary w-5 tabular-nums">
                              {idx + 1}.
                            </span>
                            <PlayerAvatarEmblem
                              displayName={entry.displayName}
                              avatarSeed={entry.avatarSeed}
                              points={emblemPts}
                              size="sm"
                            />
                            <div className="flex flex-col min-w-0">
                              <EmbellishedPlayerName
                                displayName={entry.displayName}
                                points={emblemPts}
                                showRankTitle={false}
                              />
                              <span className="font-mono text-[12px] text-light-on-surface-variant tabular-nums">
                                Mesa {entry.tableNumber} · {entry.matchesWon}/{entry.matchesPlayed} ganadas · Dif.{' '}
                                {entry.pointsDiff >= 0 ? `+${entry.pointsDiff}` : entry.pointsDiff}
                              </span>
                            </div>
                          </div>
                          <span className="font-mono text-[17px] font-bold text-light-primary tabular-nums shrink-0">
                            {entry.tournamentPoints} pts
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          ) : (
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-2xl p-6 text-center">
              <p className="font-body text-[15px] text-light-on-surface-variant">
                Selecciona o crea un campeonato de varias mesas para ver las mesas y la clasificación oficial.
              </p>
            </div>
          )}
        </div>
      </div>
    </main>
  );
};
