import { WordsService } from './words.service';

describe('WordsService', () => {
  it('returns a word from the dictionary', () => {
    const service = new WordsService(['alpha', 'beta']);
    expect(['alpha', 'beta']).toContain(service.getRandomWord());
  });

  it('skips excluded words', () => {
    const service = new WordsService(['alpha', 'beta']);
    for (let i = 0; i < 20; i++) expect(service.getRandomWord(['alpha'])).toBe('beta');
  });

  it('falls back to the full dictionary when everything is excluded', () => {
    const service = new WordsService(['alpha']);
    expect(service.getRandomWord(['alpha'])).toBe('alpha');
  });
});
