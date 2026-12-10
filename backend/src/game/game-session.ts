import { randomUUID } from 'crypto';
import {
  DISCONNECT_GRACE_MS,
  MAX_ROUNDS,
  ROUND_INTERVAL_MS,
  TICK_DURATION_MS,
  WIN_SCORE,
} from '../common/constants';
import { ServerEvent } from '../common/events';
import { GuessRecord, MatchStore, NOOP_MATCH_STORE } from '../persistence/match-store';
import { WordsService } from '../words/words.service';
import { GuessResult, RoundEngine } from './round-engine';

export interface PlayerInfo {
  playerId: string;
  username: string;
}

/** Transport abstraction so the session never touches sockets directly (easy to test). */
export interface GameEmitter {
  broadcast(event: ServerEvent, payload: unknown): void;
  toPlayer(playerId: string, event: ServerEvent, payload: unknown): void;
}

export interface GameConfig {
  tickMs: number;
  winScore: number;
  maxRounds: number;
  roundIntervalMs: number;
  disconnectGraceMs: number;
}

export const DEFAULT_GAME_CONFIG: GameConfig = {
  tickMs: TICK_DURATION_MS,
  winScore: WIN_SCORE,
  maxRounds: MAX_ROUNDS,
  roundIntervalMs: ROUND_INTERVAL_MS,
  disconnectGraceMs: DISCONNECT_GRACE_MS,
};

/**
 * GameSession: one match between two players.
 * Owns the timers and the round/match lifecycle; delegates word/guess rules to RoundEngine.
 *
 * Flow: startRound -> (tickStart -> [guesses] -> tickEnd -> revealTile)* -> roundEnd
 *       -> next round ... -> matchEnd
 */
export class GameSession {
  private readonly playerIds: [string, string];
  private readonly scores: Record<string, number> = {};
  private readonly usedWords: string[] = [];

  private engine: RoundEngine | null = null;
  private roundId = '';
  private roundNumber = 0;
  private roundGuesses: GuessRecord[] = [];
  private tickOpen = false;
  private tickEndsAt = 0;
  private finished = false;

  private tickTimer?: NodeJS.Timeout;
  private nextRoundTimer?: NodeJS.Timeout;
  private readonly graceTimers = new Map<string, NodeJS.Timeout>();

  constructor(
    readonly matchId: string,
    private readonly players: [PlayerInfo, PlayerInfo],
    private readonly emitter: GameEmitter,
    private readonly words: WordsService,
    private readonly onFinished: () => void = () => undefined,
    private readonly config: GameConfig = DEFAULT_GAME_CONFIG,
    private readonly store: MatchStore = NOOP_MATCH_STORE,
  ) {
    this.playerIds = [players[0].playerId, players[1].playerId];
    this.playerIds.forEach((id) => (this.scores[id] = 0));
  }

  get isFinished(): boolean {
    return this.finished;
  }

  start(): void {
    this.persist(() => this.store.createMatch({ matchId: this.matchId, players: this.players }));
    this.startRound();
  }

  /** Stops all timers (used on shutdown or when the match is over). */
  dispose(): void {
    clearTimeout(this.tickTimer);
    clearTimeout(this.nextRoundTimer);
    this.graceTimers.forEach((t) => clearTimeout(t));
    this.graceTimers.clear();
  }

  // ---------------------------------------------------------------- rounds

  private startRound(): void {
    this.roundNumber += 1;
    const word = this.words.getRandomWord(this.usedWords);
    this.usedWords.push(word);
    this.engine = new RoundEngine(word, this.playerIds);
    this.roundId = randomUUID();
    this.roundGuesses = [];

    // Only the length is sent: the word itself never leaves the server until roundEnd.
    this.emitter.broadcast(ServerEvent.StartRound, {
      roundId: this.roundId,
      roundNumber: this.roundNumber,
      wordLength: this.engine.wordLength,
      players: this.players,
      scores: { ...this.scores },
    });
    this.startTick();
  }

  private startTick(): void {
    const engine = this.engine!;
    engine.openTick();
    this.tickOpen = true;
    this.tickEndsAt = Date.now() + this.config.tickMs;

    // endsAt + serverTime let clients correct for clock drift/latency.
    this.emitter.broadcast(ServerEvent.TickStart, {
      roundId: this.roundId,
      unrevealedIndexes: engine.getUnrevealedIndexes(),
      tickMs: this.config.tickMs,
      endsAt: this.tickEndsAt,
      serverTime: Date.now(),
    });
    this.tickTimer = setTimeout(() => this.endTick(), this.config.tickMs);
  }

  /** Called by the timer, or early once both players have guessed. Safe to call twice. */
  private endTick(): void {
    if (!this.tickOpen || !this.engine) return;
    clearTimeout(this.tickTimer);
    this.tickOpen = false;

    const outcome = this.engine.closeTick();
    this.emitter.broadcast(ServerEvent.TickEnd, { roundId: this.roundId });

    if (outcome.kind === 'winner') return this.finishRound(outcome.playerId);
    if (outcome.kind === 'draw') return this.finishRound(null); // both correct in the same tick

    // Nobody was correct: reveal one more tile.
    const tile = this.engine.revealRandomTile();
    if (tile) this.emitter.broadcast(ServerEvent.RevealTile, { roundId: this.roundId, ...tile });

    if (this.engine.isFullyRevealed) return this.finishRound(null); // nobody got it
    this.startTick();
  }

  private finishRound(winnerId: string | null): void {
    const engine = this.engine!;
    if (winnerId) this.scores[winnerId] += 1;

    this.emitter.broadcast(ServerEvent.RoundEnd, {
      roundId: this.roundId,
      winner: winnerId,
      revealedWord: engine.word,
      scores: { ...this.scores },
    });
    this.persist(() =>
      this.store.saveRound({
        matchId: this.matchId,
        roundId: this.roundId,
        roundNumber: this.roundNumber,
        word: engine.word,
        revealedTiles: engine.revealedTiles.flatMap((revealed, i) => (revealed ? [i] : [])),
        winnerId,
        guesses: [...this.roundGuesses],
      }),
    );

    const reachedWinScore = Object.values(this.scores).some((s) => s >= this.config.winScore);
    if (reachedWinScore || this.roundNumber >= this.config.maxRounds) {
      return this.endMatch(this.leaderId());
    }
    this.nextRoundTimer = setTimeout(() => this.startRound(), this.config.roundIntervalMs);
  }

  /** Highest score wins; equal scores are a draw. */
  private leaderId(): string | 'draw' {
    const [a, b] = this.playerIds;
    if (this.scores[a] === this.scores[b]) return 'draw';
    return this.scores[a] > this.scores[b] ? a : b;
  }

  private endMatch(winner: string | 'draw', reason?: string): void {
    if (this.finished) return;
    this.finished = true;
    this.tickOpen = false;
    this.dispose();
    this.emitter.broadcast(ServerEvent.MatchEnd, {
      winner,
      finalScores: { ...this.scores },
      ...(reason ? { reason } : {}),
    });
    this.persist(() =>
      this.store.finishMatch({
        matchId: this.matchId,
        winnerId: winner === 'draw' ? null : winner,
        scores: [this.scores[this.playerIds[0]], this.scores[this.playerIds[1]]],
      }),
    );
    this.onFinished();
  }

  /** Saving must never slow down or break a live match, so failures are swallowed here. */
  private persist(write: () => Promise<void>): void {
    write().catch(() => undefined);
  }

  // ---------------------------------------------------------------- input

  /** Validates and records a guess. Never leaks correctness to the opponent. */
  submitGuess(
    playerId: string,
    roundId: string,
    guessText: string,
    timestamp: number = Date.now(),
  ): GuessResult {
    const late: GuessResult = { status: 'late', isCorrect: false };
    // Reject anything outside the active tick window (also covers stale roundIds).
    if (this.finished || !this.engine || !this.tickOpen) return late;
    if (roundId !== this.roundId || Date.now() > this.tickEndsAt) return late;

    const result = this.engine.submitGuess(playerId, guessText, timestamp);
    if (result.status === 'accepted') {
      this.roundGuesses.push({ playerId, text: guessText, isCorrect: result.isCorrect, timestamp });
    }
    this.emitter.toPlayer(playerId, ServerEvent.GuessResult, {
      roundId: this.roundId,
      status: result.status,
    });

    // Both players locked in: no reason to wait for the rest of the tick.
    if (result.status === 'accepted' && this.engine.allPlayersGuessed) this.endTick();
    return result;
  }

  /** Starts the grace timer; if the player does not return the opponent wins the match. */
  handleDisconnect(playerId: string): void {
    if (this.finished || !this.playerIds.includes(playerId) || this.graceTimers.has(playerId)) return;
    const opponentId = this.playerIds.find((id) => id !== playerId)!;
    this.emitter.toPlayer(opponentId, ServerEvent.Error, {
      code: 'opponent-disconnected',
      graceMs: this.config.disconnectGraceMs,
    });
    this.graceTimers.set(
      playerId,
      setTimeout(() => this.endMatch(opponentId, 'opponent-disconnected'), this.config.disconnectGraceMs),
    );
  }
}
