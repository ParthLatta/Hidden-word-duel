import { Module } from '@nestjs/common';
import { InMemoryMatchStore } from './in-memory-match-store';
import { MATCH_STORE } from './match-store';
import { PrismaMatchStore } from './prisma-match-store';
import { PrismaService } from './prisma.service';
import { ResilientMatchStore } from './resilient-match-store';

@Module({
  providers: [
    PrismaService,
    PrismaMatchStore,
    {
      provide: MATCH_STORE,
      inject: [PrismaMatchStore],
      // Without DATABASE_URL the game still runs, keeping history in memory only.
      useFactory: (prismaStore: PrismaMatchStore) =>
        process.env.DATABASE_URL ? new ResilientMatchStore(prismaStore) : new InMemoryMatchStore(),
    },
  ],
  exports: [MATCH_STORE],
})
export class PersistenceModule {}
