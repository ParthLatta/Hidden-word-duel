export interface PlayerRecord {
  playerId: string;
  username: string;
}

export interface GuessRecord {
  playerId: string;
  text: string;
  isCorrect: boolean;
  timestamp: number;
}

export interface MatchStart {
  matchId: string;
  players: [PlayerRecord, PlayerRecord];
}

export interface RoundRecord {
  matchId: string;
  roundId: string;
  roundNumber: number;
  word: string;
  revealedTiles: number[];
  winnerId: string | null;
  guesses: GuessRecord[];
}

export interface MatchResult {
  matchId: string;
  /** null means the match was a draw. */
  winnerId: string | null;
  /** Same order as MatchStart.players. */
  scores: [number, number];
}

/**
 * Where match history is saved. Game code only knows this interface, so the
 * database can be swapped, retried or faked without touching game rules.
 * Every write must be idempotent (safe to repeat after a retry).
 */
export interface MatchStore {
  createMatch(match: MatchStart): Promise<void>;
  saveRound(round: RoundRecord): Promise<void>;
  finishMatch(result: MatchResult): Promise<void>;
}

export const MATCH_STORE = Symbol('MATCH_STORE');

export const NOOP_MATCH_STORE: MatchStore = {
  createMatch: async () => undefined,
  saveRound: async () => undefined,
  finishMatch: async () => undefined,
};
