import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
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
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AdminActionLog,
  AdminRecord,
  Challenge,
  Championship,
  ChampionshipEntry,
  LiveMatch,
  PlayerProfile,
  SuspendedPlayer,
} from '../types/domino';
import { EmbellishedPlayerName, PlayerAvatarEmblem } from './PlayerEmblem';

interface AdminControlViewProps {
  user: User | null;
  isPrimaryAdmin: boolean;
  isAdmin: boolean;
  onBackToChampionships: () => void;
  onShowToast: (msg: string) => void;
}

type AdminTab = 'championships' | 'players' | 'live' | 'audit';

export const AdminControlView: React.FC<AdminControlViewProps> = ({
  user,
  isPrimaryAdmin,
  isAdmin,
  onBackToChampionships,
  onShowToast,
}) => {
  const [tab, setTab] = useState<AdminTab>('championships');
  const [championships, setChampionships] = useState<Championship[]>([]);
  const [selectedChampId, setSelectedChampId] = useState<string | null>(null);
  const [champEntries, setChampEntries] = useState<ChampionshipEntry[]>([]);
  const [players, setPlayers] = useState<PlayerProfile[]>([]);
  const [suspendedMap, setSuspendedMap] = useState<Record<string, SuspendedPlayer>>({});
  const [adminsMap, setAdminsMap] = useState<Record<string, AdminRecord>>({});
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [liveMatches, setLiveMatches] = useState<LiveMatch[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminActionLog[]>([]);

  useEffect(() => {
    if (!user || !isAdmin) return;

    const unsubChamps = onSnapshot(
      query(
        collection(db, 'championships'),
        where('status', 'in', ['open', 'in_progress', 'finished'])
      ),
      (snap) => {
        const list: Championship[] = [];
        snap.forEach((d) => list.push(d.data() as Championship));
        list.sort((a, b) => b.id.localeCompare(a.id));
        setChampionships(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'championships')
    );

    const unsubPlayers = onSnapshot(
      query(
        collection(db, 'players'),
        where('championshipPoints', '>=', 0),
        orderBy('championshipPoints', 'desc')
      ),
      (snap) => {
        const list: PlayerProfile[] = [];
        snap.forEach((d) => list.push(d.data() as PlayerProfile));
        setPlayers(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'players')
    );

    let unsubSuspended = () => {};
    let unsubAdmins = () => {};
    let unsubChallenges = () => {};
    let unsubLive = () => {};
    let unsubAudit = () => {};

    if (isPrimaryAdmin) {
      unsubSuspended = onSnapshot(
        query(collection(db, 'suspendedPlayers'), where('uid', '!=', '')),
        (snap) => {
          const map: Record<string, SuspendedPlayer> = {};
          snap.forEach((d) => {
            const item = d.data() as SuspendedPlayer;
            map[item.uid] = item;
          });
          setSuspendedMap(map);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'suspendedPlayers')
      );

      unsubAdmins = onSnapshot(
        query(collection(db, 'admins'), where('uid', '!=', '')),
        (snap) => {
          const map: Record<string, AdminRecord> = {};
          snap.forEach((d) => {
            const item = d.data() as AdminRecord;
            map[item.uid] = item;
          });
          setAdminsMap(map);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'admins')
      );

      unsubChallenges = onSnapshot(
        query(
          collection(db, 'challenges'),
          where('status', 'in', ['pending', 'accepted', 'declined', 'cancelled', 'finished'])
        ),
        (snap) => {
          const list: Challenge[] = [];
          snap.forEach((d) => list.push(d.data() as Challenge));
          list.sort((a, b) => b.id.localeCompare(a.id));
          setChallenges(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'challenges')
      );

      unsubLive = onSnapshot(
        query(
          collection(db, 'liveMatches'),
          where('status', 'in', ['active', 'round_pause', 'finished', 'abandoned'])
        ),
        (snap) => {
          const list: LiveMatch[] = [];
          snap.forEach((d) => list.push(d.data() as LiveMatch));
          list.sort((a, b) => b.id.localeCompare(a.id));
          setLiveMatches(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'liveMatches')
      );

      unsubAudit = onSnapshot(
        query(collection(db, 'adminActions'), where('adminUid', '!=', '')),
        (snap) => {
          const list: AdminActionLog[] = [];
          snap.forEach((d) => list.push(d.data() as AdminActionLog));
          list.sort((a, b) => b.id.localeCompare(a.id));
          setAuditLogs(list.slice(0, 30));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'adminActions')
      );
    }

    return () => {
      unsubChamps();
      unsubPlayers();
      unsubSuspended();
      unsubAdmins();
      unsubChallenges();
      unsubLive();
      unsubAudit();
    };
  }, [user, isAdmin, isPrimaryAdmin]);

  useEffect(() => {
    if (!user || !isAdmin || !selectedChampId) {
      setChampEntries([]);
      return;
    }
    const entriesPath = `championships/${selectedChampId}/entries`;
    const unsub = onSnapshot(
      query(
        collection(db, entriesPath),
        where('tournamentPoints', '>=', 0),
        orderBy('tournamentPoints', 'desc')
      ),
      (snap) => {
        const list: ChampionshipEntry[] = [];
        snap.forEach((d) => list.push(d.data() as ChampionshipEntry));
        setChampEntries(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, entriesPath)
    );
    return () => unsub();
  }, [user, isAdmin, selectedChampId]);

  if (!user || !isAdmin) {
    return (
      <main className="flex-1 w-full max-w-md lg:max-w-3xl mx-auto px-4 py-6">
        <div className="bg-light-surface-container-lowest border-2 border-light-secondary rounded-2xl p-6 flex flex-col gap-4">
          <h1 className="font-headline text-[22px] font-bold text-light-primary">
            Acceso restringido
          </h1>
          <p className="font-body text-[15px] text-light-on-surface-variant">
            Solo el Administrador Principal tiene acceso al panel de control del circuito.
          </p>
          <button
            type="button"
            onClick={onBackToChampionships}
            className="rounded-full bg-light-secondary text-light-on-secondary py-3 px-6 font-label text-[15px] font-bold cursor-pointer"
          >
            Volver a Campeonatos
          </button>
        </div>
      </main>
    );
  }

  const addAuditToBatch = (
    batch: ReturnType<typeof writeBatch>,
    actionType: string,
    summary: string
  ) => {
    const logId = `adm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    batch.set(doc(db, 'adminActions', logId), {
      id: logId,
      adminUid: user.uid,
      adminEmail: (user.email || '').slice(0, 120),
      actionType: actionType.slice(0, 48),
      summary: summary.slice(0, 160),
      createdAt: serverTimestamp(),
    });
  };

  // Championship Admin Actions
  const handleAdvanceRound = async (champ: Championship) => {
    const nextRound = Math.min(champ.totalRounds, champ.currentRound + 1);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'championships', champ.id), {
        currentRound: nextRound,
        status: 'in_progress',
        updatedAt: serverTimestamp(),
      });
      addAuditToBatch(batch, 'ADVANCE_ROUND', `Avanzó "${champ.name}" a ronda ${nextRound}`);
      await batch.commit();
      onShowToast(`Ronda ${nextRound} activada en ${champ.name}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `championships/${champ.id}`);
    }
  };

  const handleToggleChampStatus = async (champ: Championship) => {
    const nextStatus = champ.status === 'finished' ? 'in_progress' : 'finished';
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'championships', champ.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      addAuditToBatch(
        batch,
        'CHAMP_STATUS',
        `Cambió "${champ.name}" a estado ${nextStatus}`
      );
      await batch.commit();
      onShowToast(
        nextStatus === 'finished' ? `Torneo "${champ.name}" cerrado` : `Torneo "${champ.name}" reabierto`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `championships/${champ.id}`);
    }
  };

  const handleDeleteChampionship = async (champ: Championship) => {
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'championships', champ.id));
      addAuditToBatch(batch, 'DELETE_CHAMP', `Eliminó campeonato "${champ.name}"`);
      await batch.commit();
      if (selectedChampId === champ.id) setSelectedChampId(null);
      onShowToast(`Campeonato "${champ.name}" eliminado`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `championships/${champ.id}`);
    }
  };

  const handleReassignEntryTable = async (
    champId: string,
    entry: ChampionshipEntry,
    newTable: number
  ) => {
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, `championships/${champId}/entries`, entry.uid), {
        tableNumber: newTable,
        updatedAt: serverTimestamp(),
      });
      addAuditToBatch(
        batch,
        'REASSIGN_TABLE',
        `Movió a ${entry.displayName} a la Mesa ${newTable}`
      );
      await batch.commit();
      onShowToast(`${entry.displayName} asignado a Mesa ${newTable}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `championships/${champId}/entries/${entry.uid}`);
    }
  };

  const handleRemoveEntry = async (champId: string, entry: ChampionshipEntry) => {
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, `championships/${champId}/entries`, entry.uid));
      addAuditToBatch(batch, 'REMOVE_ENTRY', `Expulsó a ${entry.displayName} del torneo`);
      await batch.commit();
      onShowToast(`${entry.displayName} retirado del campeonato`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `championships/${champId}/entries/${entry.uid}`);
    }
  };

  // Player Admin Actions
  const handleAdjustPlayerPoints = async (player: PlayerProfile, delta: number) => {
    const nextPts = Math.max(0, player.championshipPoints + delta);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'players', player.uid), {
        championshipPoints: nextPts,
        updatedAt: serverTimestamp(),
      });
      addAuditToBatch(
        batch,
        'ADJUST_POINTS',
        `${delta >= 0 ? '+' : ''}${delta} pts a ${player.displayName} (total ${nextPts})`
      );
      await batch.commit();
      onShowToast(`${player.displayName}: ${nextPts} pts`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `players/${player.uid}`);
    }
  };

  const handleToggleSuspendPlayer = async (player: PlayerProfile) => {
    const isSuspended = Boolean(suspendedMap[player.uid]);
    try {
      const batch = writeBatch(db);
      const suspRef = doc(db, 'suspendedPlayers', player.uid);
      if (isSuspended) {
        batch.delete(suspRef);
        addAuditToBatch(batch, 'UNSUSPEND', `Reactivó a ${player.displayName}`);
      } else {
        batch.set(suspRef, {
          uid: player.uid,
          displayName: player.displayName,
          reason: 'Sanción administrativa del torneo',
          suspendedByUid: user.uid,
          createdAt: serverTimestamp(),
        });
        addAuditToBatch(batch, 'SUSPEND', `Suspendió a ${player.displayName}`);
      }
      await batch.commit();
      onShowToast(
        isSuspended
          ? `${player.displayName} reactivado`
          : `${player.displayName} suspendido`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `suspendedPlayers/${player.uid}`);
    }
  };

  const handleToggleDelegateAdmin = async (player: PlayerProfile) => {
    if (!isPrimaryAdmin) return;
    const alreadyAdmin = Boolean(adminsMap[player.uid]);
    try {
      const batch = writeBatch(db);
      const admRef = doc(db, 'admins', player.uid);
      if (alreadyAdmin) {
        batch.delete(admRef);
        addAuditToBatch(batch, 'REVOKE_ADMIN', `Revocó sub-admin a ${player.displayName}`);
      } else {
        batch.set(admRef, {
          uid: player.uid,
          displayName: player.displayName,
          grantedBy: user.uid,
          createdAt: serverTimestamp(),
        });
        addAuditToBatch(batch, 'GRANT_ADMIN', `Nombró sub-admin a ${player.displayName}`);
      }
      await batch.commit();
      onShowToast(
        alreadyAdmin
          ? `Permiso admin revocado a ${player.displayName}`
          : `${player.displayName} nombrado sub-administrador`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `admins/${player.uid}`);
    }
  };

  // Live Match & Challenge Admin Actions
  const handleForceCancelChallenge = async (ch: Challenge) => {
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'challenges', ch.id), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      addAuditToBatch(
        batch,
        'CANCEL_CHALLENGE',
        `Canceló reto entre ${ch.challengerName} y ${ch.targetName}`
      );
      await batch.commit();
      onShowToast('Reto cancelado por administración');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `challenges/${ch.id}`);
    }
  };

  const handleForceCloseLiveMatch = async (match: LiveMatch) => {
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'liveMatches', match.id), {
        status: 'abandoned',
        winnerTeam: match.usScore >= match.themScore ? 'us' : 'them',
        lastActionText: 'Mesa cerrada por el Administrador Principal',
        updatedAt: serverTimestamp(),
      });
      addAuditToBatch(
        batch,
        'CLOSE_MATCH',
        `Cerró mesa en directo ${match.challengerName} vs ${match.targetName}`
      );
      await batch.commit();
      onShowToast('Mesa en directo cerrada');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `liveMatches/${match.id}`);
    }
  };

  return (
    <main className="flex-1 w-full max-w-md lg:max-w-5xl mx-auto px-4 py-4 lg:py-6 flex flex-col gap-5">
      {/* Admin Authority Header */}
      <section className="bg-light-tertiary-container border-2 border-light-secondary rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-12 h-12 rounded-xl bg-light-secondary text-light-tertiary-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
              admin_panel_settings
            </span>
          </div>
          <div className="flex flex-col min-w-0">
            <span className="font-label text-[12px] font-bold text-light-primary">
              {isPrimaryAdmin ? 'Administrador Principal' : 'Administrador Delegado'}
            </span>
            <h1 className="font-headline text-[22px] leading-[26px] font-extrabold text-light-on-tertiary-container truncate">
              Centro de Control del Dominó
            </h1>
            <span className="font-mono text-[12px] text-light-on-tertiary-container truncate">
              {user.email}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onBackToChampionships}
          className="px-4 py-2 rounded-full bg-light-secondary text-light-on-secondary font-label text-[13px] font-bold cursor-pointer shrink-0"
        >
          Volver a Campeonatos
        </button>
      </section>

      {/* Segmented Control Tabs */}
      <div
        role="tablist"
        aria-label="Secciones de control"
        className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-light-surface-container-lowest border border-light-outline-variant rounded-xl"
      >
        {(
          [
            ['championships', `Campeonatos (${championships.length})`],
            ['players', `Jugadores (${players.length})`],
            ['live', `Mesas en vivo (${liveMatches.filter((m) => m.status === 'active').length})`],
            ['audit', 'Auditoría'],
          ] as Array<[AdminTab, string]>
        ).map(([key, label]) => {
          const active = tab === key;
          return (
            <button
              key={key}
              role="tab"
              aria-selected={active}
              type="button"
              onClick={() => setTab(key)}
              className={`py-2 px-3 rounded-lg font-label text-[13px] font-bold transition-colors cursor-pointer whitespace-nowrap truncate ${
                active
                  ? 'bg-light-primary text-light-on-primary shadow-xs'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Championships & Table Assignments */}
      {tab === 'championships' && (
        <section className="flex flex-col gap-4">
          {championships.length === 0 ? (
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-2xl p-6 text-center">
              <p className="font-body text-[15px] text-light-on-surface-variant">
                No hay campeonatos creados todavía.
              </p>
            </div>
          ) : (
            championships.map((champ) => {
              const isExpanded = selectedChampId === champ.id;
              return (
                <div
                  key={champ.id}
                  className="bg-light-surface-container-lowest border border-light-outline-variant rounded-2xl p-4 flex flex-col gap-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-title text-[17px] font-bold text-light-on-surface">
                          {champ.name}
                        </span>
                        <span className="font-mono text-[12px] font-bold text-light-primary">
                          {champ.status === 'finished'
                            ? 'Finalizado'
                            : `Ronda ${champ.currentRound}/${champ.totalRounds}`}
                        </span>
                      </div>
                      <span className="font-body text-[13px] text-light-on-surface-variant">
                        {champ.tablesCount} mesas · Meta {champ.targetScorePerTable} pts · Org.{' '}
                        {champ.ownerName}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedChampId(isExpanded ? null : champ.id)}
                        className="px-3 py-1.5 rounded-full bg-light-surface-container-low border border-light-outline-variant font-label text-[12px] font-bold cursor-pointer"
                      >
                        {isExpanded ? 'Ocultar mesas' : 'Gestionar mesas'}
                      </button>
                      {champ.status !== 'finished' && champ.currentRound < champ.totalRounds && (
                        <button
                          type="button"
                          onClick={() => handleAdvanceRound(champ)}
                          className="px-3 py-1.5 rounded-full bg-light-tertiary-container border border-light-secondary font-label text-[12px] font-bold text-light-on-tertiary-container cursor-pointer"
                        >
                          Avanzar ronda
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleToggleChampStatus(champ)}
                        className="px-3 py-1.5 rounded-full bg-light-secondary text-light-on-secondary font-label text-[12px] font-bold cursor-pointer"
                      >
                        {champ.status === 'finished' ? 'Reabrir' : 'Cerrar torneo'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteChampionship(champ)}
                        className="px-3 py-1.5 rounded-full bg-light-primary text-light-on-primary font-label text-[12px] font-bold cursor-pointer"
                      >
                        Eliminar
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-light-outline-variant pt-3 flex flex-col gap-2">
                      <span className="font-label text-[13px] font-bold text-light-on-surface-variant">
                        Inscritos y asignación de mesas
                      </span>
                      {champEntries.length === 0 ? (
                        <p className="font-body text-[13px] text-light-on-surface-variant">
                          Sin inscritos registrados en este torneo.
                        </p>
                      ) : (
                        champEntries.map((entry) => (
                          <div
                            key={entry.uid}
                            className="bg-light-surface-container-low rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-title text-[14px] font-bold text-light-on-surface truncate">
                                {entry.displayName}
                              </span>
                              <span className="font-mono text-[12px] text-light-primary tabular-nums">
                                {entry.tournamentPoints} pts
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <select
                                aria-label={`Mesa de ${entry.displayName}`}
                                value={entry.tableNumber}
                                onChange={(e) =>
                                  handleReassignEntryTable(
                                    champ.id,
                                    entry,
                                    Number(e.target.value)
                                  )
                                }
                                className="h-8 px-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant font-mono text-[12px]"
                              >
                                {Array.from({ length: champ.tablesCount }).map((_, i) => (
                                  <option key={i + 1} value={i + 1}>
                                    Mesa {i + 1}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => handleRemoveEntry(champ.id, entry)}
                                className="px-2.5 py-1 rounded-full bg-light-error-container text-light-on-error-container font-label text-[12px] font-bold cursor-pointer"
                              >
                                Expulsar
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </section>
      )}

      {/* TAB 2: Players Moderation, Points & Delegation */}
      {tab === 'players' && (
        <section className="flex flex-col gap-3">
          {players.map((p) => {
            const isSuspended = Boolean(suspendedMap[p.uid]);
            const isSubAdmin = Boolean(adminsMap[p.uid]);
            const isSelf = p.uid === user.uid;
            return (
              <div
                key={p.uid}
                className={`bg-light-surface-container-lowest border rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 ${
                  isSuspended ? 'border-light-primary bg-light-error-container/20' : 'border-light-outline-variant'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <PlayerAvatarEmblem
                    displayName={p.displayName}
                    avatarSeed={p.avatarSeed}
                    points={p.championshipPoints}
                    size="sm"
                  />
                  <div className="flex flex-col min-w-0">
                    <EmbellishedPlayerName
                      displayName={p.displayName}
                      points={p.championshipPoints}
                    />
                    {isSuspended && (
                      <span className="font-label text-[12px] font-bold text-light-primary">
                        Suspendido · Sin acceso a torneos ni retos
                      </span>
                    )}
                    {isSubAdmin && (
                      <span className="font-label text-[12px] font-bold text-success">
                        Sub-administrador autorizado
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleAdjustPlayerPoints(p, 2)}
                    className="px-3 py-1.5 rounded-full bg-light-tertiary-container border border-light-secondary font-mono text-[12px] font-bold text-light-on-tertiary-container cursor-pointer"
                  >
                    +2 pts
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAdjustPlayerPoints(p, -2)}
                    className="px-3 py-1.5 rounded-full bg-light-surface-container-low border border-light-outline-variant font-mono text-[12px] font-bold text-light-on-surface cursor-pointer"
                  >
                    -2 pts
                  </button>
                  {!isSelf && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleToggleSuspendPlayer(p)}
                        className={`px-3 py-1.5 rounded-full font-label text-[12px] font-bold cursor-pointer ${
                          isSuspended
                            ? 'bg-success text-on-success'
                            : 'bg-light-primary text-light-on-primary'
                        }`}
                      >
                        {isSuspended ? 'Reactivar' : 'Suspender'}
                      </button>
                      {isPrimaryAdmin && (
                        <button
                          type="button"
                          onClick={() => handleToggleDelegateAdmin(p)}
                          className="px-3 py-1.5 rounded-full bg-light-secondary text-light-on-secondary font-label text-[12px] font-bold cursor-pointer"
                        >
                          {isSubAdmin ? 'Quitar admin' : 'Hacer sub-admin'}
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* TAB 3: Live Challenges & Matches Control */}
      {tab === 'live' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-2xl p-4 flex flex-col gap-3">
            <h2 className="font-title text-[17px] font-bold text-light-on-surface">
              Mesas al tirón en curso
            </h2>
            {liveMatches.filter((m) => m.status === 'active' || m.status === 'round_pause')
              .length === 0 ? (
              <p className="font-body text-[14px] text-light-on-surface-variant">
                No hay mesas en directo activas en este momento.
              </p>
            ) : (
              liveMatches
                .filter((m) => m.status === 'active' || m.status === 'round_pause')
                .map((m) => (
                  <div
                    key={m.id}
                    className="bg-light-surface-container-low rounded-xl p-3 flex items-center justify-between gap-2"
                  >
                    <div className="flex flex-col min-w-0">
                      <span className="font-title text-[14px] font-bold text-light-on-surface truncate">
                        {m.challengerName} vs {m.targetName}
                      </span>
                      <span className="font-mono text-[12px] text-light-on-surface-variant tabular-nums">
                        Ronda {m.roundNumber} · {m.usScore} – {m.themScore} ({m.targetScore} pts)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleForceCloseLiveMatch(m)}
                      className="px-3 py-1.5 rounded-full bg-light-primary text-light-on-primary font-label text-[12px] font-bold cursor-pointer shrink-0"
                    >
                      Cerrar mesa
                    </button>
                  </div>
                ))
            )}
          </section>

          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-2xl p-4 flex flex-col gap-3">
            <h2 className="font-title text-[17px] font-bold text-light-on-surface">
              Retos en espera
            </h2>
            {challenges.filter((c) => c.status === 'pending').length === 0 ? (
              <p className="font-body text-[14px] text-light-on-surface-variant">
                No hay retos pendientes de aceptación.
              </p>
            ) : (
              challenges
                .filter((c) => c.status === 'pending')
                .map((ch) => (
                  <div
                    key={ch.id}
                    className="bg-light-surface-container-low rounded-xl p-3 flex items-center justify-between gap-2"
                  >
                    <div className="flex flex-col min-w-0">
                      <span className="font-title text-[14px] font-bold text-light-on-surface truncate">
                        {ch.challengerName} → {ch.targetName}
                      </span>
                      <span className="font-mono text-[12px] text-light-on-surface-variant tabular-nums">
                        Meta {ch.targetScore} pts · En espera
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleForceCancelChallenge(ch)}
                      className="px-3 py-1.5 rounded-full bg-light-secondary text-light-on-secondary font-label text-[12px] font-bold cursor-pointer shrink-0"
                    >
                      Cancelar
                    </button>
                  </div>
                ))
            )}
          </section>
        </div>
      )}

      {/* TAB 4: Immutable Audit Log */}
      {tab === 'audit' && (
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-2xl p-4 flex flex-col gap-2">
          <h2 className="font-title text-[18px] font-bold text-light-on-surface">
            Registro de control administrativo
          </h2>
          {auditLogs.length === 0 ? (
            <p className="font-body text-[14px] text-light-on-surface-variant">
              Aún no se han registrado acciones de control.
            </p>
          ) : (
            auditLogs.map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between gap-2 py-2 border-b border-light-outline-variant last:border-b-0"
              >
                <div className="flex flex-col min-w-0">
                  <span className="font-body text-[14px] font-bold text-light-on-surface">
                    {log.summary}
                  </span>
                  <span className="font-mono text-[11px] text-light-on-surface-variant">
                    {log.actionType} · {log.adminEmail}
                  </span>
                </div>
              </div>
            ))
          )}
        </section>
      )}
    </main>
  );
};
