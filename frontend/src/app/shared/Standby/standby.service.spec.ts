import { TestBed } from '@angular/core/testing';
import { gsap } from 'gsap';
import { SoundService } from '../../sound/sound.service';
import { playAt } from '../game-speed';
import { PageClock } from './page-clock';
import { OVER_ATTRIBUTE, STANDBY_CLASS, StandbyService } from './standby.service';

describe('StandbyService', () => {
  afterEach(() => {
    gsap.globalTimeline.clear();
    playAt(1);
    document.body.replaceChildren();
    Reflect.deleteProperty(document, 'getAnimations');
  });

  function setup() {
    const playMusic = vi.fn();
    const standBy = vi.fn(() => playMusic);
    TestBed.configureTestingModule({
      providers: [{ provide: SoundService, useValue: { standBy } }],
    });
    const over = document.body.appendChild(document.createElement('dialog'));
    const page = document.body.appendChild(document.createElement('div'));
    return {
      standby: TestBed.inject(StandbyService),
      clock: TestBed.inject(PageClock),
      standBy,
      playMusic,
      over,
      page,
    };
  }

  it('stops the clock and the music of the page, and brings them back once', () => {
    const { standby, clock, standBy, playMusic, over } = setup();
    const release = standby.hold(over);

    expect(clock.paused()).toBe(true);
    expect(standBy).toHaveBeenCalledTimes(1);
    expect(document.documentElement.classList).toContain(STANDBY_CLASS);
    expect(over.hasAttribute(OVER_ATTRIBUTE)).toBe(true);

    release();
    release();
    expect(clock.paused()).toBe(false);
    expect(playMusic).toHaveBeenCalledTimes(1);
    expect(document.documentElement.classList).not.toContain(STANDBY_CLASS);
  });

  it('stops the animations of the page, but not the ones that start over it', () => {
    const { standby, over, page } = setup();
    playAt(2);
    const held = gsap.to(page, { x: 100, duration: 10, ease: 'none' });
    held.time(4);

    const release = standby.hold(over);
    expect(gsap.globalTimeline.timeScale()).toBe(1);
    const parent = held.parent!;
    expect(parent.paused()).toBe(true);
    const fresh = gsap.to(over, { x: 100, duration: 10 });
    expect(fresh.parent).toBe(gsap.globalTimeline);
    gsap.updateRoot(gsap.ticker.time + 3);
    expect(held.time()).toBeCloseTo(4, 1);
    expect(fresh.time()).toBeGreaterThan(2);

    release();
    expect(parent.paused()).toBe(false);
    expect(gsap.globalTimeline.timeScale()).toBe(2);
    expect(held.time()).toBeCloseTo(4, 1);
  });

  it('stops the transitions of the page that are going on', () => {
    const { standby, over, page } = setup();
    const animation = (target: Element, more = {}) => ({
      playState: 'running',
      effect: { target },
      pause: vi.fn(),
      play: vi.fn(),
      ...more,
    });
    const going = animation(page);
    // The class stops those of the styles
    const styled = animation(page, { animationName: 'spin' });
    const done = animation(page, { playState: 'finished' });
    const inside = animation(over);
    Object.defineProperty(document, 'getAnimations', {
      value: () => [going, styled, done, inside],
      configurable: true,
    });

    const release = standby.hold(over);
    expect(going.pause).toHaveBeenCalledTimes(1);
    release();
    expect(going.play).toHaveBeenCalledTimes(1);
    for (const other of [styled, done, inside]) {
      expect(other.pause).not.toHaveBeenCalled();
      expect(other.play).not.toHaveBeenCalled();
    }
  });

  it('keeps the keys from the page under it, wherever the focus is', () => {
    const { standby, over, page } = setup();
    const heard = vi.fn();
    const inside = vi.fn();
    document.addEventListener('keydown', heard);
    over.addEventListener('keydown', inside);
    const press = (target: Element) =>
      target.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));

    const release = standby.hold(over);
    press(page);
    press(document.body);
    press(over);
    expect(heard).not.toHaveBeenCalled();
    expect(inside).toHaveBeenCalledTimes(1);

    release();
    press(page);
    expect(heard).toHaveBeenCalledTimes(1);
    document.removeEventListener('keydown', heard);
  });
});
