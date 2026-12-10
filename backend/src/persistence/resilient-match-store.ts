import { Logger, OnModuleDestroy } from '@nestjs/common';
import { MatchResult, MatchStart, MatchStore, RoundRecord } from './match-store';

export interface ResilientOptions {
  attempts?: number; // tries per write while the database looks healthy
  retryDelayMs?: number; // base delay between tries (grows each attempt)
  recoveryIntervalMs?: number; // how often to retry while the database is down
  maxQueue?: number; // writes buffered in memory during an outage
  maxOpFailures?: number; // a write failing this many cycles is dropped
}

interface PendingOp {
  name: string;
  run: (store: MatchStore) => Promise<void>;
  failures: number;
}

/**
 * Wraps the real store so a database outage never breaks a live match.
 * Writes are retried; if they keep failing they wait in an in-memory queue
 * (in order) and are flushed once the database answers again.
 * Its methods never reject, so game code can fire and forget.
 */
export class ResilientMatchStore implements MatchStore, OnModuleDestroy {
  private readonly logger = new Logger(ResilientMatchStore.name);
  private readonly attempts: number;
  private readonly retryDelayMs: number;
  private readonly recoveryIntervalMs: number;
  private readonly maxQueue: number;
  private readonly maxOpFailures: number;

  private queue: PendingOp[] = [];
  private chain: Promise<void> = Promise.resolve();
  private degraded = false;
  private recoveryTimer?: NodeJS.Timeout;

  constructor(
    private readonly primary: MatchStore,
    options: ResilientOptions = {},
  ) {
    this.attempts = options.attempts ?? 3;
    this.retryDelayMs = options.retryDelayMs ?? 200;
    this.recoveryIntervalMs = options.recoveryIntervalMs ?? 5_000;
    this.maxQueue = options.maxQueue ?? 1_000;
    this.maxOpFailures = options.maxOpFailures ?? 10;
  }

  get isDegraded(): boolean {
    return this.degraded;
  }

  get pendingCount(): number {
    return this.queue.length;
  }

  createMatch(match: MatchStart): Promise<void> {
    return this.enqueue('createMatch', (s) => s.createMatch(match));
  }

  saveRound(round: RoundRecord): Promise<void> {
    return this.enqueue('saveRound', (s) => s.saveRound(round));
  }

  finishMatch(result: MatchResult): Promise<void> {
    return this.enqueue('finishMatch', (s) => s.finishMatch(result));
  }

  onModuleDestroy(): void {
    clearTimeout(this.recoveryTimer);
  }

  private enqueue(name: string, run: PendingOp['run']): Promise<void> {
    if (this.queue.length >= this.maxQueue) {
      this.logger.error(`Outage buffer full (${this.maxQueue}); dropping ${name}`);
      return Promise.resolve();
    }
    this.queue.push({ name, run, failures: 0 });
    return this.flush();
  }

  /** Writes queued operations strictly in order; stops at the first one that fails. */
  private flush(): Promise<void> {
    this.chain = this.chain.then(() => this.drain()).catch(() => undefined);
    return this.chain;
  }

  private async drain(): Promise<void> {
    while (this.queue.length > 0) {
      const op = this.queue[0];
      if (await this.tryWrite(op)) {
        this.queue.shift();
        continue;
      }
      op.failures += 1;
      if (op.failures >= this.maxOpFailures) {
        this.logger.error(`Dropping ${op.name} after ${op.failures} failed cycles`);
        this.queue.shift();
        continue;
      }
      this.enterDegraded();
      return;
    }
    this.leaveDegraded();
  }

  private async tryWrite(op: PendingOp): Promise<boolean> {
    // While the database is down, one quick attempt per cycle is enough.
    const attempts = this.degraded ? 1 : this.attempts;
    for (let i = 1; i <= attempts; i++) {
      try {
        await op.run(this.primary);
        return true;
      } catch (error) {
        if (i < attempts) await this.sleep(this.retryDelayMs * i);
        else this.logger.warn(`${op.name} failed: ${(error as Error).message}`);
      }
    }
    return false;
  }

  private enterDegraded(): void {
    if (!this.degraded) {
      this.degraded = true;
      this.logger.warn('Database unavailable: buffering writes in memory');
    }
    clearTimeout(this.recoveryTimer);
    this.recoveryTimer = setTimeout(() => void this.flush(), this.recoveryIntervalMs);
    this.recoveryTimer.unref();
  }

  private leaveDegraded(): void {
    if (this.degraded) this.logger.log('Database recovered: buffered writes saved');
    this.degraded = false;
    clearTimeout(this.recoveryTimer);
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
