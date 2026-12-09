/**
 * RoundEngine: pure game logic for ONE round (no sockets, no DB, no timers).
 * The gateway/service drives it; keeping it pure makes the rules easy to unit test.
 *
 * Rules implemented here:
 *  - Tiles are tracked per index, so repeated letters are revealed one position at a time.
 *  - Guesses are only accepted while a tick is open (late ones are rejected).
 *  - Each player gets ONE guess per tick; extra submissions are ignored (anti-spam).
 *  - When the tick closes, all collected guesses are resolved together:
 *      only one player correct -> that player wins
 *      both players correct    -> draw (same tick), no points
 *      nobody correct          -> round continues
 */

export type GuessStatus = 'accepted' | 'late' | 'duplicate' | 'not-a-player';

export interface GuessResult {
  status: GuessStatus;
  isCorrect: boolean; // only meaningful when status === 'accepted'
}

export type TickOutcome =
  | { kind: 'winner'; playerId: string }
  | { kind: 'draw' }
  | { kind: 'none' };

interface TickGuess {
  text: string;
  isCorrect: boolean;
  timestamp: number;
}

export class RoundEngine {
  readonly revealedTiles: boolean[];
  private tickOpen = false;
  private tickGuesses = new Map<string, TickGuess>();

  constructor(
    readonly word: string,
    readonly playerIds: [string, string],
    private readonly random: () => number = Math.random, // injectable for tests
  ) {
    this.word = word.toLowerCase();
    this.revealedTiles = new Array(word.length).fill(false);
  }

  get wordLength(): number {
    return this.word.length;
  }

  /** Indexes of tiles still hidden (sent to clients in tickStart). */
  getUnrevealedIndexes(): number[] {
    return this.revealedTiles.flatMap((revealed, i) => (revealed ? [] : [i]));
  }

  get isFullyRevealed(): boolean {
    return this.revealedTiles.every(Boolean);
  }

  /** Opens a new guess window and clears the previous tick's guesses. */
  openTick(): void {
    this.tickGuesses.clear();
    this.tickOpen = true;
  }

  /** Records a guess if the tick is open and the player has not guessed yet this tick. */
  submitGuess(playerId: string, guessText: string, timestamp: number): GuessResult {
    if (!this.playerIds.includes(playerId)) return { status: 'not-a-player', isCorrect: false };
    if (!this.tickOpen) return { status: 'late', isCorrect: false };
    if (this.tickGuesses.has(playerId)) return { status: 'duplicate', isCorrect: false };

    const text = guessText.trim().toLowerCase();
    const isCorrect = text === this.word;
    this.tickGuesses.set(playerId, { text, isCorrect, timestamp });
    return { status: 'accepted', isCorrect };
  }

  /** True once both players have submitted, so the tick can end early. */
  get allPlayersGuessed(): boolean {
    return this.tickGuesses.size === this.playerIds.length;
  }

  /** Guesses of the current/last tick, used by the service to persist Guess rows. */
  getTickGuesses(): ReadonlyMap<string, TickGuess> {
    return this.tickGuesses;
  }

  /** Closes the window (later guesses are "late") and decides the tick result. */
  closeTick(): TickOutcome {
    this.tickOpen = false;
    const correct = [...this.tickGuesses.entries()].filter(([, g]) => g.isCorrect);
    if (correct.length === 0) return { kind: 'none' };
    if (correct.length > 1) return { kind: 'draw' };
    return { kind: 'winner', playerId: correct[0][0] };
  }

  /** Reveals one random hidden tile; returns null if everything is already revealed. */
  revealRandomTile(): { index: number; letter: string } | null {
    const hidden = this.getUnrevealedIndexes();
    if (hidden.length === 0) return null;
    const index = hidden[Math.floor(this.random() * hidden.length)];
    this.revealedTiles[index] = true;
    return { index, letter: this.word[index] };
  }
}
