import { Injectable } from '@nestjs/common';
import { WORDS } from './words.data';

@Injectable()
export class WordsService {
  constructor(private readonly dictionary: readonly string[] = WORDS) {}

  /** Returns a random dictionary word, never one in `exclude` (avoids repeats within a match). */
  getRandomWord(exclude: string[] = []): string {
    const pool = this.dictionary.filter((w) => !exclude.includes(w));
    const source = pool.length > 0 ? pool : this.dictionary; // fall back if all used
    return source[Math.floor(Math.random() * source.length)];
  }
}
