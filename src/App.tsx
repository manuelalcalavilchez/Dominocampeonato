import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { AdminControlView } from './components/AdminControlView';
import { ChampionshipsView } from './components/ChampionshipsView';
import { GameTableView } from './components/GameTableView';
import { HeaderBar } from './components/HeaderBar';
import { LiveDuelTableView } from './components/LiveDuelTableView';
import { LobbyView } from './components/LobbyView';
import { ResultsView } from './components/ResultsView';
import { Toast } from './components/Toast';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  ActiveChampionshipContext,
  AppView,
  Challenge,
  Championship,
  ChampionshipEntry,
  LiveMatch,
  MatchConfig,
  MatchResultSummary,
  PlayerProfile,
  SuspendedPlayer,
} from './types/domino';
import { calculateClassicMatchPoints } from './utils/championshipRanks';
import {
  createDefaultConfig,
  dealHands,
  findDoubleSixHolder,
  SAMPLE_DOM_482_RESULT,
} from './utils/dominoEngine';

const PRIMARY_ADMIN_EMAIL = 'arnydivision@gmail.com';

export default function App() {
  const [view, setView] = useState<AppView>('results');
  const [matchConfig, setMatchConfig] = useState<MatchConfig>(() => createDefaultConfig());
  const [activeResult, setActiveResult] = useState<MatchResultSummary>(SAMPLE_DOM_482_RESULT);
  const [lastPlayedResult, setLastPlayedResult] = useState<MatchResultSummary | null>(null);
  const [matchKey, setMatchKey] = useState(1);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Auth, Admin, Suspension, Championship & Challenges state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [playerProfile, setPlayerProfile] = useState<PlayerProfile | null>(null);
  const [isDelegatedAdmin, setIsDelegatedAdmin] = useState(false);
  const [suspendedInfo, setSuspendedInfo] = useState<SuspendedPlayer | null>(null);

  const [activeChamp, setActiveChamp] = useState<{
    championship: Championship;
    entry: ChampionshipEntry;
    context: ActiveChampionshipContext;
  } | null>(null);

  const [sentChallenges, setSentChallenges] = useState<Challenge[]>([]);
  const [receivedChallenges, setReceivedChallenges] = useState<Challenge[]>([]);
  const [activeLiveMatchId, setActiveLiveMatchId] = useState<string | null>(null);
  const launchedMatchIdsRef = useRef<Set<string>>(new Set());

  const toastTimerRef = useRef<number | null>(null);

  const isPrimaryAdmin = Boolean(
    user?.emailVerified && user.email?.toLowerCase() === PRIMARY_ADMIN_EMAIL
  );
  const isAdmin = isPrimaryAdmin || isDelegatedAdmin;

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Load current user's public championship profile, admin status & suspension status
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      setPlayerProfile(null);
      setIsDelegatedAdmin(false);
      setSuspendedInfo(null);
      return;
    }

    const unsubProfile = onSnapshot(
      doc(db, 'players', user.uid),
      (snap) => {
        if (snap.exists()) {
          setPlayerProfile(snap.data() as PlayerProfile);
        } else {
          setPlayerProfile(null);
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, `players/${user.uid}`)
    );

    const unsubAdmin = onSnapshot(
      doc(db, 'admins', user.uid),
      (snap) => {
        setIsDelegatedAdmin(snap.exists());
      },
      (error) => handleFirestoreError(error, OperationType.GET, `admins/${user.uid}`)
    );

    const unsubSusp = onSnapshot(
      doc(db, 'suspendedPlayers', user.uid),
      (snap) => {
        setSuspendedInfo(snap.exists() ? (snap.data() as SuspendedPlayer) : null);
      },
      (error) => handleFirestoreError(error, OperationType.GET, `suspendedPlayers/${user.uid}`)
    );

    return () => {
      unsubProfile();
      unsubAdmin();
      unsubSusp();
    };
  }, [authReady, user]);

  // Listen to Sent & Received Challenges for real-time duel launch
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || !playerProfile) {
      setSentChallenges([]);
      setReceivedChallenges([]);
      return;
    }

    const sentQ = query(
      collection(db, 'challenges'),
      where('challengerUid', '==', user.uid)
    );
    const recvQ = query(
      collection(db, 'challenges'),
      where('targetUid', '==', user.uid)
    );

    const unsubSent = onSnapshot(
      sentQ,
      (snap) => {
        const list: Challenge[] = [];
        snap.forEach((d) => list.push(d.data() as Challenge));
        setSentChallenges(list);

        const accepted = list.find(
          (c) =>
            c.status === 'accepted' &&
            c.liveMatchId &&
            !launchedMatchIdsRef.current.has(c.liveMatchId)
        );
        if (accepted) {
          launchedMatchIdsRef.current.add(accepted.liveMatchId);
          setActiveLiveMatchId(accepted.liveMatchId);
          setView('live_duel');
          showToast(`¡${accepted.targetName} aceptó el reto! Jugando al tirón`);
        }
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'challenges')
    );

    const unsubRecv = onSnapshot(
      recvQ,
      (snap) => {
        const list: Challenge[] = [];
        snap.forEach((d) => list.push(d.data() as Challenge));
        setReceivedChallenges(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'challenges')
    );

    return () => {
      unsubSent();
      unsubRecv();
    };
  }, [authReady, user, playerProfile, showToast]);

  const handleToggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      showToast(next ? 'Audio activo' : 'Audio silenciado');
      return next;
    });
  };

  const handleStartFreeMatch = (newConfig: MatchConfig) => {
    setActiveChamp(null);
    setActiveLiveMatchId(null);
    setMatchConfig(newConfig);
    setMatchKey((k) => k + 1);
    setView('game');
    showToast(`Mesa libre ${newConfig.roomCode} iniciada`);
  };

  const handleStartChampionshipTable = (
    championship: Championship,
    entry: ChampionshipEntry
  ) => {
    if (suspendedInfo) {
      showToast('Tu cuenta está suspendida por el Administrador Principal');
      return;
    }
    const champConfig: MatchConfig = {
      roomCode: `M${entry.tableNumber}-R${championship.currentRound}`,
      targetScore: championship.targetScorePerTable,
      players: {
        south: {
          seat: 'south',
          name: entry.displayName,
          team: 'us',
          isHuman: true,
        },
        north: { seat: 'north', name: 'Rosa', team: 'us', isHuman: false },
        west: { seat: 'west', name: 'Carlos', team: 'them', isHuman: false },
        east: { seat: 'east', name: 'Luis', team: 'them', isHuman: false },
      },
    };
    setActiveLiveMatchId(null);
    setActiveChamp({
      championship,
      entry,
      context: {
        championshipId: championship.id,
        championshipName: championship.name,
        roundNumber: championship.currentRound,
        tableNumber: entry.tableNumber,
      },
    });
    setMatchConfig(champConfig);
    setMatchKey((k) => k + 1);
    setView('game');
    showToast(`${championship.name} · Mesa ${entry.tableNumber}`);
  };

  // Challenge actions
  const handleSendChallenge = async (target: PlayerProfile, targetScore: number) => {
    if (!user || !playerProfile) return;
    if (suspendedInfo) {
      showToast('No puedes retar mientras estés suspendido');
      return;
    }
    const challengeId = `reto_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    try {
      await setDoc(doc(db, 'challenges', challengeId), {
        id: challengeId,
        challengerUid: user.uid,
        challengerName: playerProfile.displayName,
        challengerAvatar: playerProfile.avatarSeed,
        challengerPoints: playerProfile.championshipPoints,
        targetUid: target.uid,
        targetName: target.displayName,
        targetAvatar: target.avatarSeed,
        targetPoints: target.championshipPoints,
        targetScore,
        status: 'pending',
        liveMatchId: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast(`Reto enviado a ${target.displayName} (en espera)`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `challenges/${challengeId}`);
    }
  };

  const handleAcceptChallenge = async (challenge: Challenge) => {
    if (!user || !playerProfile) return;
    if (suspendedInfo) {
      showToast('No puedes aceptar retos mientras estés suspendido');
      return;
    }
    const matchId = `live_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const hands = dealHands();
    const firstTurn = findDoubleSixHolder(hands);

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'liveMatches', matchId), {
        id: matchId,
        challengeId: challenge.id,
        challengerUid: challenge.challengerUid,
        challengerName: challenge.challengerName,
        targetUid: challenge.targetUid,
        targetName: challenge.targetName,
        targetScore: challenge.targetScore,
        roundNumber: 1,
        usScore: 0,
        themScore: 0,
        currentTurn: firstTurn,
        consecutivePasses: 0,
        requireDoubleSix: true,
        turnDeadlineMs: Date.now() + 25000,
        status: 'active',
        winnerTeam: '',
        lastActionText: 'Partida al tirón · Sale el doble seis (6-6)',
        lastPlayedTileId: '',
        chain: [],
        hands,
        roundsSummary: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.update(doc(db, 'challenges', challenge.id), {
        status: 'accepted',
        liveMatchId: matchId,
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      launchedMatchIdsRef.current.add(matchId);
      setActiveLiveMatchId(matchId);
      setView('live_duel');
      showToast(`Reto aceptado · Jugando al tirón contra ${challenge.challengerName}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `liveMatches/${matchId}`);
    }
  };

  const handleDeclineChallenge = async (challenge: Challenge) => {
    try {
      await updateDoc(doc(db, 'challenges', challenge.id), {
        status: 'declined',
        liveMatchId: challenge.liveMatchId || '',
        updatedAt: serverTimestamp(),
      });
      showToast(`Reto de ${challenge.challengerName} rechazado`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `challenges/${challenge.id}`);
    }
  };

  const handleCancelChallenge = async (challenge: Challenge) => {
    try {
      await updateDoc(doc(db, 'challenges', challenge.id), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      showToast('Reto cancelado');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `challenges/${challenge.id}`);
    }
  };

  const handleDuelFinished = async (summary: MatchResultSummary, match: LiveMatch) => {
    if (!user || !playerProfile) {
      setLastPlayedResult(summary);
      setActiveResult(summary);
      setView('results');
      return;
    }

    const amChallenger = user.uid === match.challengerUid;
    const myTeamScore = amChallenger ? match.usScore : match.themScore;
    const oppTeamScore = amChallenger ? match.themScore : match.usScore;
    const myWon =
      (amChallenger && summary.winnerTeam === 'us') ||
      (!amChallenger && summary.winnerTeam === 'them');

    const { earnedPoints } = myWon
      ? calculateClassicMatchPoints(myTeamScore, oppTeamScore)
      : { earnedPoints: 0 };
    const diff = myTeamScore - oppTeamScore;

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'players', user.uid), {
        championshipPoints: playerProfile.championshipPoints + earnedPoints,
        matchesPlayed: playerProfile.matchesPlayed + 1,
        matchesWon: playerProfile.matchesWon + (myWon ? 1 : 0),
        pointsDifference: playerProfile.pointsDifference + diff,
        totalDominoPips: playerProfile.totalDominoPips + myTeamScore,
        updatedAt: serverTimestamp(),
      });

      if (match.challengeId) {
        batch.update(doc(db, 'challenges', match.challengeId), {
          status: 'finished',
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      showToast(
        myWon
          ? `¡Victoria al tirón! +${earnedPoints} pts oficiales`
          : 'Partida al tirón finalizada'
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `players/${user.uid}`);
    }

    const enriched: MatchResultSummary = {
      ...summary,
      earnedChampionshipPoints: earnedPoints,
    };
    setActiveLiveMatchId(null);
    setLastPlayedResult(enriched);
    setActiveResult(enriched);
    setView('results');
  };

  const handleMatchComplete = async (summary: MatchResultSummary) => {
    if (!activeChamp || !user || !playerProfile) {
      setLastPlayedResult(summary);
      setActiveResult(summary);
      setView('results');
      return;
    }

    const { championship, entry, context } = activeChamp;
    const { earnedPoints, isWin } = calculateClassicMatchPoints(
      summary.usTotalScore,
      summary.themTotalScore
    );
    const diff = summary.usTotalScore - summary.themTotalScore;

    const enrichedSummary: MatchResultSummary = {
      ...summary,
      championshipContext: context,
      earnedChampionshipPoints: earnedPoints,
    };

    try {
      const batch = writeBatch(db);
      const myResultId = `r${context.roundNumber}_m${context.tableNumber}_${user.uid.slice(0, 6)}`;
      const myResultRef = doc(db, `championships/${championship.id}/tableResults`, myResultId);

      batch.set(myResultRef, {
        id: myResultId,
        championshipId: championship.id,
        roundNumber: context.roundNumber,
        tableNumber: context.tableNumber,
        recordedByUid: user.uid,
        usPairLabel: `${entry.displayName} + ${summary.config.players.north.name}`,
        themPairLabel: `${summary.config.players.west.name} + ${summary.config.players.east.name}`,
        usScore: summary.usTotalScore,
        themScore: summary.themTotalScore,
        winnerTeam: summary.winnerTeam,
        createdAt: serverTimestamp(),
      });

      for (let t = 1; t <= championship.tablesCount; t++) {
        if (t === context.tableNumber) continue;
        const simId = `r${context.roundNumber}_m${t}_sim_${Date.now().toString(36)}`;
        const simRef = doc(db, `championships/${championship.id}/tableResults`, simId);
        const simUs = championship.targetScorePerTable + Math.floor(Math.random() * 28);
        const simThem = Math.floor(championship.targetScorePerTable * (0.45 + Math.random() * 0.45));
        const usWinsSim = Math.random() > 0.45;
        batch.set(simRef, {
          id: simId,
          championshipId: championship.id,
          roundNumber: context.roundNumber,
          tableNumber: t,
          recordedByUid: user.uid,
          usPairLabel: `Pareja Mesa ${t}A`,
          themPairLabel: `Pareja Mesa ${t}B`,
          usScore: usWinsSim ? simUs : simThem,
          themScore: usWinsSim ? simThem : simUs,
          winnerTeam: usWinsSim ? 'us' : 'them',
          createdAt: serverTimestamp(),
        });
      }

      const entryRef = doc(db, `championships/${championship.id}/entries`, user.uid);
      batch.update(entryRef, {
        displayName: playerProfile.displayName,
        avatarSeed: playerProfile.avatarSeed,
        tableNumber: entry.tableNumber,
        tournamentPoints: entry.tournamentPoints + earnedPoints,
        pointsDiff: entry.pointsDiff + diff,
        matchesPlayed: entry.matchesPlayed + 1,
        matchesWon: entry.matchesWon + (isWin ? 1 : 0),
        updatedAt: serverTimestamp(),
      });

      const playerRef = doc(db, 'players', user.uid);
      batch.update(playerRef, {
        championshipPoints: playerProfile.championshipPoints + earnedPoints,
        matchesPlayed: playerProfile.matchesPlayed + 1,
        matchesWon: playerProfile.matchesWon + (isWin ? 1 : 0),
        pointsDifference: playerProfile.pointsDifference + diff,
        totalDominoPips: playerProfile.totalDominoPips + summary.usTotalScore,
        updatedAt: serverTimestamp(),
      });

      if (championship.ownerUid === user.uid && championship.status !== 'finished') {
        const champRef = doc(db, 'championships', championship.id);
        const isLastRound = championship.currentRound >= championship.totalRounds;
        batch.update(champRef, {
          currentRound: isLastRound ? championship.currentRound : championship.currentRound + 1,
          status: isLastRound ? 'finished' : 'in_progress',
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      showToast(
        earnedPoints > 0
          ? `¡+${earnedPoints} pts oficiales sumados a tu rango!`
          : 'Acta de mesa registrada en el campeonato'
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `championships/${championship.id}`);
    }

    setLastPlayedResult(enrichedSummary);
    setActiveResult(enrichedSummary);
    setView('results');
  };

  const handleRematch = () => {
    setMatchConfig(activeResult.config);
    setMatchKey((k) => k + 1);
    setView('game');
  };

  const handleViewSampleResults = () => {
    setActiveResult(SAMPLE_DOM_482_RESULT);
    setView('results');
  };

  const handleViewLastResults = () => {
    if (lastPlayedResult) {
      setActiveResult(lastPlayedResult);
      setView('results');
    }
  };

  const pendingIncoming = receivedChallenges.filter((c) => c.status === 'pending');

  const headerProps = (() => {
    switch (view) {
      case 'results':
        return {
          title: 'Juan, el rey del dominó',
          subtitle: `Fin de partida · ${activeResult.config.roomCode}`,
          showBack: true,
          backLabel: 'Volver al lobby',
          onBack: () => setView('lobby'),
        };
      case 'game':
        return {
          title: 'Juan, el rey del dominó',
          subtitle: activeChamp
            ? `${activeChamp.context.championshipName} · Mesa ${activeChamp.context.tableNumber}`
            : `${matchConfig.roomCode} · Meta ${matchConfig.targetScore} pts`,
          showBack: true,
          backLabel: activeChamp ? 'Volver al campeonato' : 'Volver al lobby',
          onBack: () => setView(activeChamp ? 'championships' : 'lobby'),
        };
      case 'live_duel':
        return {
          title: 'Juan, el rey del dominó',
          subtitle: 'Reto directo · Partida al tirón',
          showBack: false,
        };
      case 'championships':
        return {
          title: 'Juan, el rey del dominó',
          subtitle: 'Campeonatos y Retos · Al tirón',
          showBack: true,
          backLabel: 'Volver al lobby',
          onBack: () => setView('lobby'),
        };
      case 'admin':
        return {
          title: 'Juan, el rey del dominó',
          subtitle: 'Control del Administrador Principal',
          showBack: true,
          backLabel: 'Volver a Campeonatos',
          onBack: () => setView('championships'),
        };
      case 'lobby':
      default:
        return {
          title: 'Juan, el rey del dominó',
          subtitle: 'Dominó por parejas · 2 vs 2',
          showBack: false,
        };
    }
  })();

  return (
    <div className="min-h-screen w-full bg-light-surface text-light-on-surface flex flex-col relative">
      <div className="w-full max-w-md lg:max-w-5xl mx-auto bg-light-surface flex flex-col flex-1">
        <HeaderBar
          title={headerProps.title}
          subtitle={headerProps.subtitle}
          showBack={headerProps.showBack}
          backLabel={headerProps.backLabel}
          onBack={headerProps.onBack}
          soundEnabled={soundEnabled}
          onToggleSound={handleToggleSound}
        />

        {/* Global Pending Challenge Notification Banner */}
        {pendingIncoming.length > 0 && view !== 'live_duel' && view !== 'championships' && view !== 'admin' && (
          <div className="mx-4 mt-3 bg-light-tertiary-container border-2 border-light-secondary rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 shadow-sm">
            <div className="flex items-center gap-2 min-w-0">
              <span className="material-symbols-outlined text-[22px] text-light-primary shrink-0" aria-hidden="true">
                notifications_active
              </span>
              <span className="font-title text-[14px] font-bold text-light-on-tertiary-container truncate">
                ¡{pendingIncoming[0].challengerName} te reta ({pendingIncoming[0].targetScore} pts al tirón)!
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleAcceptChallenge(pendingIncoming[0])}
                className="px-4 py-1.5 rounded-full bg-light-primary text-light-on-primary font-label text-[13px] font-bold cursor-pointer"
              >
                Aceptar y jugar
              </button>
              <button
                type="button"
                onClick={() => handleDeclineChallenge(pendingIncoming[0])}
                className="px-3 py-1.5 rounded-full bg-light-secondary text-light-on-secondary font-label text-[13px] font-bold cursor-pointer"
              >
                Rechazar
              </button>
            </div>
          </div>
        )}

        {view === 'results' && (
          <ResultsView
            result={activeResult}
            onRematch={handleRematch}
            onBackToLobby={() => setView('lobby')}
            onBackToChampionship={
              activeResult.championshipContext || activeResult.isLiveDuel
                ? () => setView('championships')
                : undefined
            }
            onShowToast={showToast}
          />
        )}

        {view === 'lobby' && (
          <LobbyView
            config={matchConfig}
            lastMatchResult={lastPlayedResult}
            playerProfile={playerProfile}
            isAdmin={isAdmin}
            onStartMatch={handleStartFreeMatch}
            onOpenChampionships={() => setView('championships')}
            onOpenAdmin={() => setView('admin')}
            onViewSampleResults={handleViewSampleResults}
            onViewLastResults={handleViewLastResults}
          />
        )}

        {view === 'championships' && (
          <ChampionshipsView
            user={user}
            authReady={authReady}
            playerProfile={playerProfile}
            isAdmin={isAdmin}
            suspendedInfo={suspendedInfo}
            sentChallenges={sentChallenges}
            receivedChallenges={receivedChallenges}
            onSendChallenge={handleSendChallenge}
            onAcceptChallenge={handleAcceptChallenge}
            onDeclineChallenge={handleDeclineChallenge}
            onCancelChallenge={handleCancelChallenge}
            onOpenAdmin={() => setView('admin')}
            onStartChampionshipTable={handleStartChampionshipTable}
            onBackToFreePlay={() => setView('lobby')}
            onShowToast={showToast}
          />
        )}

        {view === 'admin' && (
          <AdminControlView
            user={user}
            isPrimaryAdmin={isPrimaryAdmin}
            isAdmin={isAdmin}
            onBackToChampionships={() => setView('championships')}
            onShowToast={showToast}
          />
        )}

        {view === 'game' && (
          <GameTableView
            key={matchKey}
            config={matchConfig}
            soundEnabled={soundEnabled}
            onMatchComplete={handleMatchComplete}
            onShowToast={showToast}
          />
        )}

        {view === 'live_duel' && activeLiveMatchId && user && playerProfile && (
          <LiveDuelTableView
            matchId={activeLiveMatchId}
            currentUid={user.uid}
            playerProfile={playerProfile}
            soundEnabled={soundEnabled}
            onDuelFinished={handleDuelFinished}
            onShowToast={showToast}
          />
        )}
      </div>

      <Toast message={toastMessage} />
    </div>
  );
}
