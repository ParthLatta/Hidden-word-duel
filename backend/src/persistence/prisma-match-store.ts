import { Injectable } from '@nestjs/common';
import { MatchResult, MatchStart, MatchStore, RoundRecord } from './match-store';
import { PrismaService } from './prisma.service';

/**
 * PostgreSQL implementation. Every write is idempotent, so the resilient
 * wrapper can safely retry it after a timeout or a lost connection.
 *
 * Player.username is unique in the schema, so a player is found or created by
 * username. The in-game playerId (a random id per socket) is therefore mapped
 * to the real Player.id for the lifetime of the match.
 */
@Injectable()
export class PrismaMatchStore implements MatchStore {
  /** matchId -> (in-game playerId -> Player.id in the database) */
  private readonly playerIds = new Map<string, Map<string, string>>();

  constructor(private readonly prisma: PrismaService) {}

  async createMatch({ matchId, players }: MatchStart): Promise<void> {
    const ids = await this.prisma.$transaction(async (tx) => {
      const dbIds = new Map<string, string>();
      for (const p of players) {
        const row = await tx.player.upsert({
          where: { username: p.username },
          update: {},
          create: { username: p.username },
        });
        dbIds.set(p.playerId, row.id);
      }
      const [one, two] = players;
      await tx.match.upsert({
        where: { id: matchId },
        update: {},
        create: {
          id: matchId,
          player1Id: dbIds.get(one.playerId)!,
          player2Id: dbIds.get(two.playerId)!,
        },
      });
      return dbIds;
    });
    this.playerIds.set(matchId, ids);
  }

  async saveRound(round: RoundRecord): Promise<void> {
    const { matchId, roundId, roundNumber, word, revealedTiles, winnerId, guesses } = round;
    const winnerDbId = winnerId ? this.dbPlayerId(matchId, winnerId) : null;
    // The schema stores one boolean per tile instead of a list of revealed indexes.
    const tiles = Array.from({ length: word.length }, (_, i) => revealedTiles.includes(i));

    await this.prisma.$transaction([
      this.prisma.round.upsert({
        where: { id: roundId },
        update: { revealedTiles: tiles, winnerId: winnerDbId, endedAt: new Date() },
        create: {
          id: roundId,
          matchId,
          roundNumber,
          word,
          revealedTiles: tiles,
          winnerId: winnerDbId,
          endedAt: new Date(),
        },
      }),
      // Replace guesses so a retried write never duplicates rows.
      this.prisma.guess.deleteMany({ where: { roundId } }),
      this.prisma.guess.createMany({
        data: guesses.map((g) => ({
          roundId,
          playerId: this.dbPlayerId(matchId, g.playerId),
          guess: g.text,
          isCorrect: g.isCorrect,
          timestamp: new Date(g.timestamp),
        })),
      }),
    ]);
  }

  async finishMatch({ matchId, winnerId, scores }: MatchResult): Promise<void> {
    const winnerDbId = winnerId ? this.dbPlayerId(matchId, winnerId) : null;

    await this.prisma.$transaction(async (tx) => {
      // Only an "ongoing" match is updated, so a retry cannot count a win twice.
      const { count } = await tx.match.updateMany({
        where: { id: matchId, status: 'ongoing' },
        data: { score1: scores[0], score2: scores[1], status: 'completed' },
      });
      if (count === 1 && winnerDbId) {
        await tx.player.update({
          where: { id: winnerDbId },
          data: { totalWins: { increment: 1 } },
        });
      }
    });
    this.playerIds.delete(matchId);
  }

  private dbPlayerId(matchId: string, playerId: string): string {
    const id = this.playerIds.get(matchId)?.get(playerId);
    if (!id) throw new Error(`Unknown player ${playerId} for match ${matchId}`);
    return id;
  }
}