import { Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PrimeNG } from 'primeng/config';
import { applyTheme, PRIME_NG_SETTINGS } from './prime-ng';
import { PokeGamePreset } from './preset';

describe('applyTheme', () => {
  it('gives PrimeNG the preset of the game', () => {
    applyTheme(TestBed.inject(Injector));

    expect(TestBed.inject(PrimeNG).theme()).toBe(PRIME_NG_SETTINGS.theme);
    expect(PRIME_NG_SETTINGS.theme.preset).toBe(PokeGamePreset);
    expect(PRIME_NG_SETTINGS.theme.options).toMatchSnapshot();
  });
});
