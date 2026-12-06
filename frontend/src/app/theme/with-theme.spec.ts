import { Injector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PrimeNG } from 'primeng/config';
import { PRIME_NG_SETTINGS } from './prime-ng';
import { withTheme } from './with-theme';

describe('withTheme', () => {
  it('loads the page once PrimeNG has its theme', async () => {
    const page = { name: 'page' };

    const loaded = await runInInjectionContext(TestBed.inject(Injector), () =>
      withTheme(Promise.resolve(page)),
    );

    expect(loaded).toBe(page);
    expect(TestBed.inject(PrimeNG).theme()).toBe(PRIME_NG_SETTINGS.theme);
  });
});
