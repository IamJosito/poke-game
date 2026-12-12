import { TestBed } from '@angular/core/testing';
import { PHONE_SCREEN } from './phone-screen';

describe('PHONE_SCREEN', () => {
  const original = window.matchMedia;
  afterEach(() => {
    window.matchMedia = original;
  });

  it('asks each time whether the screen is narrower than md', () => {
    let matches = false;
    window.matchMedia = ((query: string) => ({
      matches: matches && query === '(max-width: 767.98px)',
    })) as typeof window.matchMedia;
    const isPhone = TestBed.inject(PHONE_SCREEN);

    expect(isPhone()).toBe(false);
    matches = true;
    expect(isPhone()).toBe(true);
  });
});
