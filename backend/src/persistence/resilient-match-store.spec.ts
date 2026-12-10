import { MatchStore } from './match-store';
import { ResilientMatchStore } from './resilient-match-store';

const start = { matchId: 'm1', players: [{ playerId: 'a', username: 'A' }, { playerId: 'b', username: 'B' }] } as any;
const round = { matchId: 'm1', roundId: 'r1' } as any;
const result = { matchId: 'm1', winnerId: 'a', scores: [1, 0] } as any;

function fakePrimary() {
  const calls: string[] = [];
  const state = { failures: 0 };
  const guard = (name: string) => async () => {
    if (state.failures > 0) {
      state.failures -= 1;
      throw new Error('db down');
    }
    calls.push(name);
  };
  const store: MatchStore = {
    createMatch: jest.fn(guard('createMatch')),
    saveRound: jest.fn(guard('saveRound')),
    finishMatch: jest.fn(guard('finishMatch')),
  };
  return { store, calls, state };
}

const options = { attempts: 3, retryDelayMs: 0, recoveryIntervalMs: 60_000 };

describe('ResilientMatchStore', () => {
  let resilient: ResilientMatchStore;
  afterEach(() => resilient.onModuleDestroy());

  it('passes writes straight through when the database is healthy', async () => {
    const { store, calls } = fakePrimary();
    resilient = new ResilientMatchStore(store, options);
    await resilient.createMatch(start);
    await resilient.saveRound(round);
    expect(calls).toEqual(['createMatch', 'saveRound']);
    expect(resilient.isDegraded).toBe(false);
  });

  it('retries a transient failure and stays healthy', async () => {
    const { store, calls, state } = fakePrimary();
    resilient = new ResilientMatchStore(store, options);
    state.failures = 2;
    await resilient.createMatch(start);
    expect(calls).toEqual(['createMatch']);
    expect(store.createMatch).toHaveBeenCalledTimes(3);
    expect(resilient.isDegraded).toBe(false);
  });

  it('buffers writes during an outage without throwing, then flushes them in order', async () => {
    const { store, calls, state } = fakePrimary();
    resilient = new ResilientMatchStore(store, options);
    state.failures = 100;
    await expect(resilient.createMatch(start)).resolves.toBeUndefined();
    await resilient.saveRound(round);
    expect(resilient.isDegraded).toBe(true);
    expect(resilient.pendingCount).toBe(2);

    state.failures = 0; // database comes back
    await resilient.finishMatch(result);
    expect(calls).toEqual(['createMatch', 'saveRound', 'finishMatch']);
    expect(resilient.pendingCount).toBe(0);
    expect(resilient.isDegraded).toBe(false);
  });

  it('drops a write that keeps failing so it cannot block the queue forever', async () => {
    const { store, state } = fakePrimary();
    resilient = new ResilientMatchStore(store, { ...options, maxOpFailures: 2 });
    state.failures = 100;
    await resilient.createMatch(start);
    await resilient.saveRound(round);
    expect(resilient.pendingCount).toBeLessThan(2);
  });
});
