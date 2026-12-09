import { Module } from '@nestjs/common';
import { WordsService } from './words.service';

@Module({
  providers: [{ provide: WordsService, useFactory: () => new WordsService() }],
  exports: [WordsService],
})
export class WordsModule {}
