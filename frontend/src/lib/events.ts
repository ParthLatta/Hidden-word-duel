/** Event names and payloads shared with the NestJS server (see backend/src/common/events.ts). */
export const ClientEvent = { JoinLobby: 'joinLobby', SubmitGuess: 'submitGuess' } as const;

export const ServerEvent = {
  LobbyJoined: 'lobbyJoined',
  StartRound: 'startRound',
  TickStart: 'tickStart',
  TickEnd: 'tickEnd',
  RevealTile: 'revealTile',
  RoundEnd: 'roundEnd',
  MatchEnd: 'matchEnd',
  GuessResult: 'guessResult',
  Error: 'error',
} as const;

export interface PlayerInfo {
  playerId: string;
  username: string;
}

export type Scores = Record<string, number>;

export interface LobbyJoinedPayload extends PlayerInfo {}

export interface StartRoundPayload {
  roundId: string;
  roundNumber: number;
  wordLength: number;
  players: [PlayerInfo, PlayerInfo];
  scores: Scores;
}

export interface TickStartPayload {
  roundId: string;
  unrevealedIndexes: number[];
  tickMs: number;
  endsAt: number; // server clock, ms
  serverTime: number; // server clock when sent, ms
}

export interface TickEndPayload {
  roundId: string;
}

export interface RevealTilePayload {
  roundId: string;
  index: number;
  letter: string;
}

export interface RoundEndPayload {
  roundId: string;
  winner: string | null;
  revealedWord: string;
  scores: Scores;
}

export interface MatchEndPayload {
  winner: string | 'draw';
  finalScores: Scores;
  reason?: string;
}

export interface GuessResultPayload {
  roundId: string;
  status: 'accepted' | 'late' | 'duplicate' | 'not-a-player';
}

export interface ErrorPayload {
  code: string;
  graceMs?: number;
}
