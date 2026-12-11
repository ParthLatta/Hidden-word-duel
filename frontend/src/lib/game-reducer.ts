import type {
  ErrorPayload,
  GuessResultPayload,
  LobbyJoinedPayload,
  MatchEndPayload,
  PlayerInfo,
  RevealTilePayload,
  RoundEndPayload,
  Scores,
  StartRoundPayload,
  TickEndPayload,
  TickStartPayload,
} from './events';

export type Phase = 'idle' | 'queueing' | 'playing' | 'roundOver' | 'matchOver';

export interface GameState {
  phase: Phase;
  me: PlayerInfo | null;
  players: PlayerInfo[];
  scores: Scores;
  roundId: string;
  roundNumber: number;
  tiles: (string | null)[];
  tickOpen: boolean;
  tickMs: number;
  tickEndsAt: number; // server clock
  clockOffset: number; // serverTime - clientTime, corrects latency/drift
  hasGuessed: boolean;
  guessProblem: string | null;
  roundResult: { winnerId: string | null; word: string } | null;
  matchResult: { winnerId: string | 'draw'; reason?: string } | null;
  message: string | null; // errors and notices shown to the player
}

export const initialState: GameState = {
  phase: 'idle',
  me: null,
  players: [],
  scores: {},
  roundId: '',
  roundNumber: 0,
  tiles: [],
  tickOpen: false,
  tickMs: 0,
  tickEndsAt: 0,
  clockOffset: 0,
  hasGuessed: false,
  guessProblem: null,
  roundResult: null,
  matchResult: null,
  message: null,
};

export type GameAction =
  | { type: 'joinRequested' }
  | { type: 'reset' }
  | { type: 'connectionLost'; message: string }
  | { type: 'lobbyJoined'; payload: LobbyJoinedPayload }
  | { type: 'startRound'; payload: StartRoundPayload }
  | { type: 'tickStart'; payload: TickStartPayload; receivedAt: number }
  | { type: 'tickEnd'; payload: TickEndPayload }
  | { type: 'revealTile'; payload: RevealTilePayload }
  | { type: 'roundEnd'; payload: RoundEndPayload }
  | { type: 'matchEnd'; payload: MatchEndPayload }
  | { type: 'guessSent' }
  | { type: 'guessResult'; payload: GuessResultPayload }
  | { type: 'serverError'; payload: ErrorPayload };

const GUESS_PROBLEMS: Record<string, string> = {
  late: 'Too late: that tick had already ended.',
  duplicate: 'You already guessed this tick.',
};

export function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'joinRequested':
      return { ...initialState, phase: 'queueing' };

    case 'reset':
      return initialState;

    case 'connectionLost':
      return state.phase === 'matchOver'
        ? state
        : { ...initialState, message: action.message };

    case 'lobbyJoined':
      return { ...state, me: action.payload };

    case 'startRound': {
      const p = action.payload;
      return {
        ...state,
        phase: 'playing',
        players: p.players,
        scores: p.scores,
        roundId: p.roundId,
        roundNumber: p.roundNumber,
        tiles: Array<string | null>(p.wordLength).fill(null),
        tickOpen: false,
        hasGuessed: false,
        guessProblem: null,
        roundResult: null,
      };
    }

    case 'tickStart': {
      if (action.payload.roundId !== state.roundId) return state;
      return {
        ...state,
        tickOpen: true,
        tickMs: action.payload.tickMs,
        tickEndsAt: action.payload.endsAt,
        clockOffset: action.payload.serverTime - action.receivedAt,
        hasGuessed: false,
        guessProblem: null,
      };
    }

    case 'tickEnd':
      return action.payload.roundId === state.roundId ? { ...state, tickOpen: false } : state;

    case 'revealTile': {
      if (action.payload.roundId !== state.roundId) return state;
      const tiles = [...state.tiles];
      tiles[action.payload.index] = action.payload.letter;
      return { ...state, tiles };
    }

    case 'roundEnd': {
      if (action.payload.roundId !== state.roundId) return state;
      return {
        ...state,
        phase: 'roundOver',
        tickOpen: false,
        scores: action.payload.scores,
        roundResult: { winnerId: action.payload.winner, word: action.payload.revealedWord },
      };
    }

    case 'matchEnd':
      return {
        ...state,
        phase: 'matchOver',
        tickOpen: false,
        scores: action.payload.finalScores,
        matchResult: { winnerId: action.payload.winner, reason: action.payload.reason },
      };

    case 'guessSent':
      return { ...state, hasGuessed: true, guessProblem: null };

    case 'guessResult': {
      if (action.payload.roundId !== state.roundId) return state;
      const problem = GUESS_PROBLEMS[action.payload.status];
      return problem ? { ...state, guessProblem: problem } : state;
    }

    case 'serverError': {
      const { code, graceMs } = action.payload;
      if (code === 'invalid-username') {
        return { ...initialState, message: 'Pick a name between 1 and 20 characters.' };
      }
      if (code === 'opponent-disconnected') {
        const seconds = Math.round((graceMs ?? 0) / 1000);
        return { ...state, message: `Your opponent disconnected. They have ${seconds}s to come back.` };
      }
      return { ...state, message: 'Something went wrong. Please try again.' };
    }

    default:
      return state;
  }
}

export function usernameOf(state: GameState, playerId: string | null): string {
  if (!playerId) return 'Nobody';
  return state.players.find((p) => p.playerId === playerId)?.username ?? 'Unknown';
}
