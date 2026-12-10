import { MatchResult, MatchStart, MatchStore, RoundRecord } from './match-store';

/** Keeps history in process memory. Used without a database and in tests. */
export class InMemoryMatchStore implements MatchStore {
  readonly matches = new Map<string, MatchStart & { result?: MatchResult }>();
  readonly rounds = new Map<string, RoundRecord>();

  async createMatch(match: MatchStart): Promise<void> {
    if (!this.matches.has(match.matchId)) this.matches.set(match.matchId, match);
  }

  async saveRound(round: RoundRecord): Promise<void> {
    this.rounds.set(round.roundId, round);
  }

  async finishMatch(result: MatchResult): Promise<void> {
    const match = this.matches.get(result.matchId);
    if (match) match.result = result;
  }
}
