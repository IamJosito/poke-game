import { TestBed } from '@angular/core/testing';
import { LanguageService } from '../../services/language.service';
import { cleanLimit, isLimitComplete, limitPhrase } from './limit-text';

describe('limit text', () => {
  const language = () => TestBed.inject(LanguageService);

  it.each([
    [{ uses: 5, reset: 'DAILY' } as const, '5 uses a day, back at 00:00 UTC.'],
    [
      { uses: 1, reset: 'HOURS', every: 1 } as const,
      '1 use every hour, counting from the first use.',
    ],
    [
      { uses: 3, reset: 'DAYS', every: 2 } as const,
      '3 uses every 2 days, counting from the first use.',
    ],
    [{ uses: 3, reset: 'WEEKS' } as const, '3 uses every week, counting from the first use.'],
    [{ uses: 3, reset: 'DATES' } as const, 'Choose the first and the last date.'],
  ])('sums up %o', (limit, phrase) => {
    expect(limitPhrase(limit, language())).toBe(phrase);
  });

  it('keeps only what each reset takes', () => {
    const all = { uses: 2, every: 3, from: '2026-01-01', to: '2026-01-02' };

    expect(cleanLimit({ ...all, reset: 'DAILY' })).toEqual({ uses: 2, reset: 'DAILY' });
    expect(cleanLimit({ ...all, reset: 'WEEKS' })).toEqual({ uses: 2, reset: 'WEEKS', every: 3 });
    expect(cleanLimit({ uses: 2, reset: 'HOURS' })).toEqual({ uses: 2, reset: 'HOURS', every: 1 });
    expect(cleanLimit({ ...all, reset: 'DATES' })).toEqual({
      uses: 2,
      reset: 'DATES',
      from: '2026-01-01',
      to: '2026-01-02',
    });
    expect(isLimitComplete({ uses: 2, reset: 'DATES', from: '2026-01-01' })).toBe(false);
  });
});
