import { ServerEvent } from '../common/events';
import { WordsService } from '../words/words.service';
import { GameConfig, GameEmitter, GameSession } from './game-session';

const A = { playerId: 'a', username: 'Alice' };
const B = { playerId: 'b', username: 'Bob' };

const config: GameConfig = {
  tickMs: 1000,
  winScore: 2,
  maxRounds: 5,
  roundIntervalMs: 500,
  disconnectGraceMs: 2000,
};

function setup(word = 'ab', overrides: Partial<GameConfig> = {}) {
  const events: { event: ServerEvent; payload: any; to?: string }[] = [];
  const emitter: GameEmitter = {
    broadcast: (event, payload) => events.push({ event, payload }),
    toPlayer: (to, event, payload) => events.push({ event, payload, to }),
  };
  const words = { getRandomWord: () => word } as unknown as WordsService;
  const onFinished = jest.fn();
  const session = new GameSession('m1', [A, B], emitter, words, onFinished, { ...config, ...overrides });
  const of = (event: ServerEvent) => events.filter((e) => e.event === event);
  const roundId = () => of(ServerEvent.StartRound).at(-1)!.payload.roundId as string;
  return { session, events, of, roundId, onFinished };
}

describe('GameSession', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('starts a round hiding the word and opens the first tick', () => {
    const { session, of } = setup('apple');
    session.start();
    const start = of(ServerEvent.StartRound)[0].payload;
    expect(start.wordLength).toBe(5);
    expect(JSON.stringify(start)).not.toContain('apple');
    expect(of(ServerEvent.TickStart)[0].payload.unrevealedIndexes).toEqual([0, 1, 2, 3, 4]);
  });

  it('reveals one tile per expired tick and ends the round when all are revealed', () => {
    const { session, of } = setup('ab');
    session.start();
    jest.advanceTimersByTime(1000);
    expect(of(ServerEvent.RevealTile)).toHaveLength(1);
    jest.advanceTimersByTime(1000);
    expect(of(ServerEvent.RevealTile)).toHaveLength(2);
    const end = of(ServerEvent.RoundEnd)[0].payload;
    expect(end).toMatchObject({ winner: null, revealedWord: 'ab' });
  });

  it('gives the point to the only correct player and ends the round immediately', () => {
    const { session, of, roundId } = setup('ab');
    session.start();
    session.submitGuess('a', roundId(), 'xx');
    session.submitGuess('b', roundId(), 'ab'); // both submitted -> tick ends early
    expect(of(ServerEvent.RoundEnd)[0].payload).toMatchObject({ winner: 'b', scores: { a: 0, b: 1 } });
  });

  it('declares a draw (no points) when both guess correctly in the same tick', () => {
    const { session, of, roundId } = setup('ab');
    session.start();
    session.submitGuess('a', roundId(), 'ab');
    session.submitGuess('b', roundId(), 'ab');
    expect(of(ServerEvent.RoundEnd)[0].payload).toMatchObject({ winner: null, scores: { a: 0, b: 0 } });
  });

  it('rejects late guesses, wrong round ids and duplicates', () => {
    const { session, roundId } = setup('ab');
    session.start();
    expect(session.submitGuess('a', 'wrong-round', 'ab').status).toBe('late');
    expect(session.submitGuess('a', roundId(), 'zz').status).toBe('accepted');
    expect(session.submitGuess('a', roundId(), 'ab').status).toBe('duplicate');
  });

  it('rejects guesses once the tick window has closed', () => {
    const { session, roundId } = setup('ab', { tickMs: 1000 });
    session.start();
    const id = roundId();
    session.submitGuess('a', id, 'zz');
    session.submitGuess('b', id, 'zz'); // both in -> tick ended early, round over (word is 2 tiles)
    jest.advanceTimersByTime(1000);
    jest.advanceTimersByTime(1000); // all tiles revealed -> round over, next round not started yet
    expect(session.submitGuess('a', id, 'ab').status).toBe('late');
  });

  it('acks only the submitting player and never leaks correctness', () => {
    const { session, events, roundId } = setup('ab');
    session.start();
    session.submitGuess('a', roundId(), 'ab');
    const ack = events.find((e) => e.event === ServerEvent.GuessResult)!;
    expect(ack.to).toBe('a');
    expect(ack.payload).toEqual({ roundId: roundId(), status: 'accepted' });
  });

  it('ends the match when a player reaches the win score and reports final scores', () => {
    const { session, of, roundId, onFinished } = setup('ab');
    session.start();
    session.submitGuess('a', roundId(), 'ab');
    session.submitGuess('b', roundId(), 'no');
    jest.advanceTimersByTime(500); // next round
    session.submitGuess('a', roundId(), 'ab');
    session.submitGuess('b', roundId(), 'no');
    expect(of(ServerEvent.MatchEnd)[0].payload).toMatchObject({ winner: 'a', finalScores: { a: 2, b: 0 } });
    expect(onFinished).toHaveBeenCalledTimes(1);
    expect(session.isFinished).toBe(true);
  });

  it('ends in a draw when max rounds pass with equal scores', () => {
    const { session, of } = setup('a', { maxRounds: 1 });
    session.start();
    jest.advanceTimersByTime(1000); // single tile revealed -> nobody guessed
    expect(of(ServerEvent.MatchEnd)[0].payload).toMatchObject({ winner: 'draw' });
  });

  it('awards the match to the opponent after the disconnect grace period', () => {
    const { session, of } = setup('ab');
    session.start();
    session.handleDisconnect('a');
    jest.advanceTimersByTime(1999);
    expect(of(ServerEvent.MatchEnd)).toHaveLength(0);
    jest.advanceTimersByTime(1);
    expect(of(ServerEvent.MatchEnd)[0].payload).toMatchObject({ winner: 'b', reason: 'opponent-disconnected' });
  });
});
