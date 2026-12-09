import { RoundEngine } from './round-engine';

const P1 = 'p1';
const P2 = 'p2';
const make = (word = 'noon') => new RoundEngine(word, [P1, P2], () => 0);

describe('RoundEngine', () => {
  describe('tile reveal', () => {
    it('starts fully hidden', () => {
      const e = make('apple');
      expect(e.wordLength).toBe(5);
      expect(e.getUnrevealedIndexes()).toEqual([0, 1, 2, 3, 4]);
    });

    it('reveals each position separately, even for repeated letters', () => {
      const e = make('noon');
      const first = e.revealRandomTile();
      const second = e.revealRandomTile();
      expect(first!.index).not.toBe(second!.index);
      expect(e.getUnrevealedIndexes()).toHaveLength(2);
    });

    it('returns null once all tiles are revealed', () => {
      const e = make('ab');
      e.revealRandomTile();
      e.revealRandomTile();
      expect(e.isFullyRevealed).toBe(true);
      expect(e.revealRandomTile()).toBeNull();
    });
  });

  describe('guess handling', () => {
    it('rejects guesses when no tick is open (late submission)', () => {
      expect(make().submitGuess(P1, 'noon', 1).status).toBe('late');
    });

    it('rejects guesses from non-players', () => {
      const e = make();
      e.openTick();
      expect(e.submitGuess('hacker', 'noon', 1).status).toBe('not-a-player');
    });

    it('accepts only the first guess per player per tick', () => {
      const e = make();
      e.openTick();
      expect(e.submitGuess(P1, 'moon', 1).status).toBe('accepted');
      expect(e.submitGuess(P1, 'noon', 2).status).toBe('duplicate');
      expect(e.closeTick()).toEqual({ kind: 'none' }); // the ignored correct guess did not count
    });

    it('is case/whitespace insensitive', () => {
      const e = make();
      e.openTick();
      expect(e.submitGuess(P1, '  NOON ', 1).isCorrect).toBe(true);
    });

    it('allows a new guess in the next tick', () => {
      const e = make();
      e.openTick();
      e.submitGuess(P1, 'moon', 1);
      e.closeTick();
      e.openTick();
      expect(e.submitGuess(P1, 'noon', 2).status).toBe('accepted');
    });

    it('rejects guesses after the tick is closed', () => {
      const e = make();
      e.openTick();
      e.closeTick();
      expect(e.submitGuess(P1, 'noon', 1).status).toBe('late');
    });
  });

  describe('tick resolution', () => {
    it('declares the only correct player the winner', () => {
      const e = make();
      e.openTick();
      e.submitGuess(P1, 'moon', 1);
      e.submitGuess(P2, 'noon', 2);
      expect(e.closeTick()).toEqual({ kind: 'winner', playerId: P2 });
    });

    it('declares a draw when both guess correctly in the same tick', () => {
      const e = make();
      e.openTick();
      e.submitGuess(P1, 'noon', 1);
      e.submitGuess(P2, 'noon', 1);
      expect(e.closeTick()).toEqual({ kind: 'draw' });
    });

    it('reports when both players have guessed so the tick can end early', () => {
      const e = make();
      e.openTick();
      e.submitGuess(P1, 'a', 1);
      expect(e.allPlayersGuessed).toBe(false);
      e.submitGuess(P2, 'b', 1);
      expect(e.allPlayersGuessed).toBe(true);
    });
  });
});
