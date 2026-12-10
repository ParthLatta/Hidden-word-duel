import { ServerEvent } from '../common/events';
import { InMemoryMatchStore } from '../persistence/in-memory-match-store';
import { WordsService } from '../words/words.service';
import { GameConfig, GameEmitter, GameSession } from './game-session';

const A = { playerId: 'a', username: 'Alice' };
const B = { playerId: 'b', username: 'Bob' };
const config: GameConfig = { tickMs: 1000, winScore: 2, maxRounds: 5, roundIntervalMs: 500, disconnectGraceMs: 2000 };

function setup() {
  const store = new InMemoryMatchStore();
  let roundId = '';
  const emitter: GameEmitter = {
    broadcast: (event, payload: any) => {
      if (event === ServerEvent.StartRound) roundId = payload.roundId;
    },
    toPlayer: () => undefined,
  };
  const words = { getRandomWord: () => 'ab' } as unknown as WordsService;
  const session = new GameSession('m1', [A, B], emitter, words, () => undefined, config, store);
  return { session, store, roundId: () => roundId };
}

describe('GameSession persistence', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('records the match, each round with its guesses, and the final result', () => {
    const { session, store, roundId } = setup();
    session.start();
    expect(store.matches.get('m1')?.players).toEqual([A, B]);

    const firstRound = roundId();
    session.submitGuess('a', firstRound, 'ab');
    session.submitGuess('b', firstRound, 'no');
    expect(store.rounds.get(firstRound)).toMatchObject({
      matchId: 'm1',
      roundNumber: 1,
      word: 'ab',
      winnerId: 'a',
    });
    expect(store.rounds.get(firstRound)!.guesses.map((g) => [g.playerId, g.text, g.isCorrect])).toEqual([
      ['a', 'ab', true],
      ['b', 'no', false],
    ]);

    jest.advanceTimersByTime(500);
    session.submitGuess('a', roundId(), 'ab');
    session.submitGuess('b', roundId(), 'no');
    expect(store.matches.get('m1')?.result).toEqual({ matchId: 'm1', winnerId: 'a', scores: [2, 0] });
  });

  it('keeps guesses from earlier ticks of the same round', () => {
    const { session, store, roundId } = setup();
    session.start();
    const id = roundId();
    session.submitGuess('a', id, 'zz');
    session.submitGuess('b', id, 'yy'); // tick ends early, one tile revealed, next tick opens
    session.submitGuess('a', id, 'ab');
    session.submitGuess('b', id, 'no');
    expect(store.rounds.get(id)!.guesses).toHaveLength(4);
    expect(store.rounds.get(id)!.revealedTiles).toHaveLength(1);
  });

  it('awards the match to the opponent in the record when a player disconnects', () => {
    const { session, store } = setup();
    session.start();
    session.handleDisconnect('a');
    jest.advanceTimersByTime(2000);
    expect(store.matches.get('m1')?.result).toMatchObject({ winnerId: 'b' });
  });
});
