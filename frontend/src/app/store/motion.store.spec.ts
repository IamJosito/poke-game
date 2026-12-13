import { TestBed } from '@angular/core/testing';
import { CALM_MOTION, NO_MOTION } from '../shared/reduced-motion';
import { MOTION_SETTINGS_KEY, MotionStore } from './motion.store';

describe('MotionStore', () => {
  const original = window.matchMedia;

  afterEach(() => {
    window.matchMedia = original;
    localStorage.clear();
  });

  /** A system that asks for less motion or not, and that can change its mind */
  function system(matches: boolean) {
    const media = { matches, listener: () => undefined as void };
    window.matchMedia = (() => ({
      get matches() {
        return media.matches;
      },
      addEventListener: (_: string, listener: () => void) => (media.listener = listener),
      removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia;
    return media;
  }

  const attribute = () => document.documentElement.getAttribute('data-motion');

  it('follows the system until a level is chosen', () => {
    const media = system(false);
    const store = TestBed.inject(MotionStore);
    TestBed.tick();
    expect([store.level(), attribute()]).toEqual(['all', 'all']);
    expect(store.stillMedia()).toBe('(prefers-reduced-motion: reduce)');

    media.matches = true;
    media.listener();
    TestBed.tick();
    expect([store.level(), attribute()]).toEqual(['none', 'none']);
  });

  it('saves the chosen level, which wins over the system', () => {
    system(true);
    const store = TestBed.inject(MotionStore);

    store.choose('all');
    TestBed.tick();

    expect([store.level(), attribute(), store.stillMedia()]).toEqual(['all', 'all', 'not all']);
    expect(localStorage.getItem(MOTION_SETTINGS_KEY)).toBe('all');
  });

  it('starts with the saved level, and ignores an unknown one', () => {
    localStorage.setItem(MOTION_SETTINGS_KEY, 'none');
    expect(TestBed.inject(MotionStore).stillMedia()).toBe('all');

    localStorage.setItem(MOTION_SETTINGS_KEY, 'whatever');
    TestBed.resetTestingModule();
    expect(TestBed.inject(MotionStore).level()).toBe('all');
  });

  it.each([
    ['all', false, false],
    ['reduced', false, true],
    ['none', true, true],
  ] as const)('with %s motion, stops everything: %s, big moves: %s', (level, still, calm) => {
    TestBed.inject(MotionStore).choose(level);

    expect([TestBed.inject(NO_MOTION)(), TestBed.inject(CALM_MOTION)()]).toEqual([still, calm]);
  });
});
