import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../../../testing/html';
import { BALLS } from '../../balls/ball-catalog';
import { CaptureAnimator } from '../../capture-animator';
import { NO_MOTION } from '../../../../shared/reduced-motion';
import { FLIGHT_PATHS } from '../../throw-physics';
import { DEFAULT_EFFECTS, effectGuide, effectKey, ballEffects } from '../ball-effects';
import { SEEN_EFFECTS_KEY, SeenEffectsService } from '../seen-effects.service';
import { EffectGuideComponent } from './effect-guide';

describe('EffectGuideComponent', () => {
  afterEach(() => localStorage.clear());

  /** Every effect of the catalog */
  const everyEffect = () =>
    new Set(BALLS.flatMap(({ animation }) => ballEffects(animation).map(effectKey)));

  async function setup(reducedMotion = false, seenAll = true) {
    const move = () => vi.fn((..._: unknown[]) => Promise.resolve());
    const animator = {
      offset: vi.fn(() => ({ x: 0, y: -130 })),
      fly: move(),
      absorb: move(),
      celebrate: move(),
      clear: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: CaptureAnimator, useValue: animator },
        { provide: NO_MOTION, useValue: () => reducedMotion },
      ],
    });
    if (seenAll) {
      TestBed.inject(SeenEffectsService).see(BALLS.map(({ animation }) => animation));
    }
    const fixture = TestBed.createComponent(EffectGuideComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const entry = (name: string) =>
      [...element.querySelectorAll<HTMLButtonElement>('.effect-entry')].find(
        (button) => button.querySelector('strong')!.textContent!.trim() === name,
      )!;
    const press = async (button: Element) => {
      (button as HTMLButtonElement).click();
      await fixture.whenStable();
    };
    return { element, animator, entry, press };
  }

  it('lists every effect seen, by kind', async () => {
    const groups = effectGuide(everyEffect());
    expect(groups.map(({ kind, examples }) => [kind, examples.length])).toEqual([
      ['flight', Object.keys(FLIGHT_PATHS).length],
      ['trail', 1],
      ['impact', 6],
      ['burst', 6],
    ]);

    const { element } = await setup();
    expect(element.querySelectorAll('.effect-entry')).toHaveLength(22);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('always has the effects of the default throw, and remembers the rest across visits', async () => {
    const { element } = await setup(false, false);
    const entries = () =>
      [...element.querySelectorAll('.effect-entry strong')].map((name) => name.textContent!.trim());
    expect(entries()).toEqual(['Arc', 'Trail', 'Flash', 'Fountain']);
    expect(DEFAULT_EFFECTS).toEqual([
      'flight.arc',
      'trail.trail',
      'impact.flash',
      'burst.fountain',
    ]);

    const seen = TestBed.inject(SeenEffectsService);
    seen.see([BALLS.find(({ name }) => name === 'safari-ball')!.animation]);
    expect(JSON.parse(localStorage.getItem(SEEN_EFFECTS_KEY)!)).toEqual([
      ...DEFAULT_EFFECTS,
      'flight.lob',
      'impact.quake',
      'burst.rain',
    ]);
    // Nothing new: nothing is written again
    localStorage.removeItem(SEEN_EFFECTS_KEY);
    seen.see([BALLS[0].animation]);
    expect(localStorage.getItem(SEEN_EFFECTS_KEY)).toBeNull();
  });

  it('reads the effects seen on a previous visit, and forgets a broken list', async () => {
    const http = { providers: [provideHttpClient(), provideHttpClientTesting()] };
    TestBed.configureTestingModule(http);
    localStorage.setItem(SEEN_EFFECTS_KEY, JSON.stringify(['impact.quake', 7, 'impact.unknown']));
    expect([...TestBed.inject(SeenEffectsService).seen()]).toEqual([
      ...DEFAULT_EFFECTS,
      'impact.quake',
    ]);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule(http);
    localStorage.setItem(SEEN_EFFECTS_KEY, '{broken');
    expect([...TestBed.inject(SeenEffectsService).seen()]).toEqual(DEFAULT_EFFECTS);
  });

  it('gives each kind its own colour class', async () => {
    const { element } = await setup();
    const tints = [...element.querySelectorAll('section')].map(({ classList }) =>
      [...classList].find((name) => name.startsWith('effect-')),
    );

    expect(tints).toEqual(['effect-flight', 'effect-trail', 'effect-impact', 'effect-burst']);
  });

  it('plays each example up to the part it explains, always with the basic ball', async () => {
    const { element, animator, entry, press } = await setup();
    const thrown = () => element.querySelector<HTMLImageElement>('app-effect-demo img')!.src;
    // The first throw is shown at once
    expect(animator.fly).toHaveBeenCalledTimes(1);
    expect(animator.absorb).not.toHaveBeenCalled();

    await press(entry('Trail'));
    expect(animator.fly.mock.calls.at(-1)![1]).toMatchObject({ trail: true });
    expect(animator.absorb).not.toHaveBeenCalled();

    await press(entry('Quake'));
    expect(animator.fly.mock.calls.at(-1)![1]).toMatchObject({ impact: 'quake', trail: false });
    expect(thrown()).toContain('poke-ball.png');
    expect(element.querySelector('[data-example-ball]')!.textContent).toContain('Poké Ball');
    expect(animator.absorb).toHaveBeenCalledTimes(1);
    expect(animator.celebrate).not.toHaveBeenCalled();

    await press(entry('Rain'));
    expect(animator.celebrate).toHaveBeenCalledTimes(1);
    expect(element.querySelector('[data-description]')!.textContent!.trim()).toBe(
      'They pour down from above.',
    );
    // Each new demo drops the particles of the one before
    expect(animator.clear).toHaveBeenCalledTimes(3);
  });

  it('plays the same example again', async () => {
    const { element, animator, press } = await setup();

    await press(element.querySelector('[data-replay]')!);

    expect(animator.fly).toHaveBeenCalledTimes(2);
    expect(element.querySelector('[data-still]')).toBeNull();
  });

  it('keeps the character of a particle that Font Awesome cannot draw', () => {
    const glyphs = BALLS.map(({ animation }) => ballEffects(animation).at(-1)!.symbol)
      .filter((symbol) => 'glyph' in symbol)
      .map((symbol) => ('glyph' in symbol ? symbol.glyph : ''));

    expect(glyphs).toEqual(['🕸', '🫧']);
  });

  it('says why the example is not complete with less motion', async () => {
    const { element } = await setup(true);

    expect(element.querySelector('[data-still]')!.textContent).toContain('Animations are reduced');
  });
});
