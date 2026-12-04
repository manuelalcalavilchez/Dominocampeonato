export type AppView = 'lobby' | 'game' | 'results' | 'championships' | 'live_duel' | 'admin';

export type TeamId = 'us' | 'them';

export type PlayerSeat = 'south' | 'east' | 'north' | 'west';

export interface PlayerInfo {
  seat: PlayerSeat;
  name: string;
  team: TeamId;
  isHuman: boolean;
}

export interface DominoTileData {
  id: string;
  a: number;
  b: number;
}

export interface PlacedTile {
  id: string;
  left: number;
  right: number;
  isDouble: boolean;
  playedBy: PlayerSeat;
}

export type PlaySide = 'left' | 'right';

export interface PlayerPipBreakdown {
  seat: PlayerSeat;
  name: string;
  team: TeamId;
  pips: number;
  remainingTiles: DominoTileData[];
}

export interface RoundResult {
  roundNumber: number;
  winnerTeam: TeamId | 'draw';
  winnerName: string;
  reason: 'domino' | 'trancado';
  usPoints: number;
  themPoints: number;
  losingPairBreakdown: PlayerPipBreakdown[];
  winningTile: DominoTileData;
}

export interface MatchConfig {
  roomCode: string;
  targetScore: number;
  players: Record<PlayerSeat, PlayerInfo>;
}

export interface ActiveChampionshipContext {
  championshipId: string;
  championshipName: string;
  roundNumber: number;
  tableNumber: number;
}

export interface MatchResultSummary {
  config: MatchConfig;
  usTotalScore: number;
  themTotalScore: number;
  winnerTeam: TeamId;
  rounds: RoundResult[];
  winningTile: DominoTileData;
  isSampleDemo?: boolean;
  championshipContext?: ActiveChampionshipContext;
  earnedChampionshipPoints?: number;
  isLiveDuel?: boolean;
}

export type AvatarSeed = 'olive' | 'jamon' | 'cheese' | 'domino' | 'crown';

export interface PlayerProfile {
  uid: string;
  displayName: string;
  avatarSeed: AvatarSeed;
  championshipPoints: number;
  matchesPlayed: number;
  matchesWon: number;
  pointsDifference: number;
  totalDominoPips: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PlayerPrivateInfo {
  uid: string;
  email: string;
  mobileLabel: string;
  updatedAt?: unknown;
}

export interface Championship {
  id: string;
  name: string;
  ownerUid: string;
  ownerName: string;
  tablesCount: number;
  targetScorePerTable: number;
  currentRound: number;
  totalRounds: number;
  status: 'open' | 'in_progress' | 'finished';
  participantCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChampionshipEntry {
  uid: string;
  displayName: string;
  avatarSeed: AvatarSeed;
  tableNumber: number;
  tournamentPoints: number;
  pointsDiff: number;
  matchesPlayed: number;
  matchesWon: number;
  joinedAt?: unknown;
  updatedAt?: unknown;
}

export interface ChampionshipTableResult {
  id: string;
  championshipId: string;
  roundNumber: number;
  tableNumber: number;
  recordedByUid: string;
  usPairLabel: string;
  themPairLabel: string;
  usScore: number;
  themScore: number;
  winnerTeam: TeamId;
  createdAt?: unknown;
}

export type ChallengeStatus = 'pending' | 'accepted' | 'declined' | 'cancelled' | 'finished';

export interface Challenge {
  id: string;
  challengerUid: string;
  challengerName: string;
  challengerAvatar: AvatarSeed;
  challengerPoints: number;
  targetUid: string;
  targetName: string;
  targetAvatar: AvatarSeed;
  targetPoints: number;
  targetScore: number;
  status: ChallengeStatus;
  liveMatchId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LiveRoundSummaryItem {
  roundNumber: number;
  usPoints: number;
  themPoints: number;
  winnerName: string;
  reason: 'domino' | 'trancado';
}

export interface LiveMatch {
  id: string;
  challengeId: string;
  challengerUid: string;
  challengerName: string;
  targetUid: string;
  targetName: string;
  targetScore: number;
  roundNumber: number;
  usScore: number;
  themScore: number;
  currentTurn: PlayerSeat;
  consecutivePasses: number;
  requireDoubleSix: boolean;
  turnDeadlineMs: number;
  status: 'active' | 'round_pause' | 'finished' | 'abandoned';
  winnerTeam: '' | TeamId;
  lastActionText: string;
  lastPlayedTileId: string;
  chain: PlacedTile[];
  hands: Record<PlayerSeat, DominoTileData[]>;
  roundsSummary: LiveRoundSummaryItem[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SuspendedPlayer {
  uid: string;
  displayName: string;
  reason: string;
  suspendedByUid: string;
  createdAt?: unknown;
}

export interface AdminRecord {
  uid: string;
  displayName: string;
  grantedBy: string;
  createdAt?: unknown;
}

export interface AdminActionLog {
  id: string;
  adminUid: string;
  adminEmail: string;
  actionType: string;
  summary: string;
  createdAt?: unknown;
}
