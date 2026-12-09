import { Module } from '@nestjs/common';
import { LobbyService } from '../lobby/lobby.service';
import { WordsModule } from '../words/words.module';
import { GameGateway } from './game.gateway';

@Module({
  imports: [WordsModule],
  providers: [GameGateway, LobbyService],
})
export class GameModule {}
