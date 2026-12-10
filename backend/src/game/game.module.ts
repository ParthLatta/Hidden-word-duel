import { Module } from '@nestjs/common';
import { LobbyService } from '../lobby/lobby.service';
import { PersistenceModule } from '../persistence/persistence.module';
import { WordsModule } from '../words/words.module';
import { GameGateway } from './game.gateway';

@Module({
  imports: [WordsModule, PersistenceModule],
  providers: [GameGateway, LobbyService],
})
export class GameModule {}
