import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FeedbackService } from '../../shared/Feedback/feedback.service';
import { CALM_MOTION, NO_MOTION } from '../../shared/reduced-motion';
import { SoundService } from '../../sound/sound.service';
import { ArcadeStore } from '../../store/arcade.store';
import { AuthStore } from '../../store/auth.store';
import { CaptureStore } from '../../store/capture.store';
import { loadHeldItems } from '../../catalog/held-items';
import { snapshotHtml } from '../../testing/html';
import { EncounterMode, RoundResult, WildEncounter } from '../wild-encounter';
import { RoundEndComponent } from './round-end';
import { VictoryAnimator } from './victory-animator';

const EARNED = { pokedollars: 850, shinyTokens: 0, firstCaptureBonus: 500, berryBonus: 100 };

describe('RoundEndComponent', () => {
  afterEach(() => vi.useRealTimers());

  async function setup({
    closing = 'won' as 'won' | 'fled',
    mode = 'story' as EncounterMode,
    result = { earned: EARNED, record: false, copy: 1 } as RoundResult | null,
    loggedIn = true,
  } = {}) {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const outcome = signal(result);
    const fullBoxes = signal<object | null>(null);
    const encounter = {
      mode,
      closing: signal(closing),
      result: outcome,
      shown: signal(true),
      reveal: vi.fn(),
      payCoin: vi.fn(),
      payAll: vi.fn(),
      settle: vi.fn(),
      advance: vi.fn(),
    };
    let finish!: () => void;
    const run = {
      done: new Promise<void>((resolve) => (finish = resolve)),
      skip: vi.fn(() => finish()),
      stop: vi.fn(),
    };
    const animator = { play: vi.fn(() => run) };
    const sound = { play: vi.fn() };
    const feedback = { pop: vi.fn(), sparks: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: WildEncounter, useValue: encounter },
        { provide: VictoryAnimator, useValue: animator },
        { provide: SoundService, useValue: sound },
        { provide: FeedbackService, useValue: feedback },
        { provide: ArcadeStore, useValue: { gameCaptures: () => 4, nextReward: () => 50 } },
        { provide: AuthStore, useValue: { isLoggedIn: () => loggedIn } },
        { provide: CaptureStore, useValue: { fullBoxes } },
        { provide: CALM_MOTION, useValue: () => false },
        { provide: NO_MOTION, useValue: () => false },
      ],
    });
    const fixture = TestBed.createComponent(RoundEndComponent);
    fixture.componentRef.setInput('scene', document.createElement('section'));
    const mon = document.createElement('div');
    fixture.componentRef.setInput('mon', mon);
    fixture.componentRef.setInput('name', 'Bulbasaur');
    fixture.componentRef.setInput('rarity', 'common');
    TestBed.tick();
    const element = fixture.nativeElement as HTMLElement;
    const find = (selector: string) => element.querySelector<HTMLElement>(selector);
    const settle = async () => {
      for (let turn = 0; turn < 3; turn++) {
        await Promise.resolve();
        TestBed.tick();
      }
    };
    const wait = async (milliseconds: number) => {
      vi.advanceTimersByTime(milliseconds);
      await settle();
    };
    const tap = async () => {
      element.click();
      await settle();
    };
    const sounds = () => sound.play.mock.calls.map(([effect]) => effect as string);
    return {
      ...{ fixture, element, find, encounter, animator, run, feedback, outcome, fullBoxes },
      ...{ settle, wait, tap, sounds, finish: () => finish() },
    };
  }

  it('tells the bonus of the throw effect only when there is one', async () => {
    const earned = { ...EARNED, effectBonus: 125 };
    const bonus = await setup({ result: { earned, record: false, copy: 1 } });
    expect(bonus.find('[data-line="effect"]')!.textContent).toContain('₽125');
    expect(bonus.find('[data-line="effect"]')!.textContent).toContain('Throw effect');

    TestBed.resetTestingModule();
    const none = await setup();
    expect(none.find('[data-line="effect"]')).toBeNull();
  });

  it('tells a visitor which copy it is, and nothing about money', async () => {
    const story = await setup({ loggedIn: false, result: { record: false, copy: 1 } });
    expect(story.find('[data-line="copy"]')).not.toBeNull();
    expect(story.find('[data-total]')).toBeNull();
    expect(story.element.textContent).not.toContain('₽');

    TestBed.resetTestingModule();
    const arcade = await setup({
      loggedIn: false,
      mode: 'arcade',
      result: { record: false, copy: null },
    });
    expect(arcade.find('[data-streak]')).not.toBeNull();
    expect(arcade.find('[data-next-reward]')).toBeNull();
    expect(arcade.element.textContent).not.toContain('₽');
  });

  it('celebrates, tells what the catch earned and brings the next Pokémon by itself', async () => {
    const game = await setup();
    expect(game.animator.play).toHaveBeenCalled();
    expect(game.find('[data-skip]')).not.toBeNull();
    expect(snapshotHtml(game.element)).toMatchSnapshot();

    game.finish();
    await game.settle();
    expect(game.encounter.payAll).toHaveBeenCalled();
    expect(game.encounter.settle).toHaveBeenCalled();
    expect(game.find('[data-skip]')).toBeNull();
    expect(game.find('[data-bar]')!.style.animationDuration).toBe('1300ms');

    await game.wait(1300);
    expect(game.sounds()).toContain('whoosh');
    await game.wait(250);
    expect(game.encounter.advance).toHaveBeenCalledTimes(1);
  });

  it('skips the celebration with a tap, and the bar with another one', async () => {
    const game = await setup();

    await game.tap();
    expect(game.run.skip).toHaveBeenCalled();
    expect(game.encounter.advance).not.toHaveBeenCalled();

    await game.tap();
    await game.tap();
    await game.wait(250);
    expect(game.encounter.advance).toHaveBeenCalledTimes(1);
  });

  it('waits for the server, and for the full Boxes to be read, before going on', async () => {
    const game = await setup({ result: null });
    game.finish();
    await game.settle();
    expect(game.find('[data-saving]')).not.toBeNull();
    expect(game.find('[data-bar]')).toBeNull();

    game.fullBoxes.set({});
    game.outcome.set({ earned: EARNED, record: false, copy: null });
    await game.settle();
    expect(game.find('[data-bar]')).toBeNull();
    expect(game.find('[data-line="copy"]')).toBeNull();

    game.fullBoxes.set(null);
    await game.settle();
    expect(game.find('[data-bar]')).not.toBeNull();
  });

  it('numbers a copy of a Pokémon the trainer already had', async () => {
    const earned = { pokedollars: 250, shinyTokens: 2, firstCaptureBonus: 0 };
    const game = await setup({ result: { earned, record: false, copy: 3 } });

    expect(game.find('[data-line="copy"]')!.textContent).toContain('3');
    expect(game.find('[data-line="shiny"]')!.textContent).toContain('+2');
    expect(game.find('[data-line="first"]')).toBeNull();
  });

  it('shows the item the Pokémon held, and leaves time to read it', async () => {
    await loadHeldItems();
    const heldItem = { id: 'leftovers', money: null };
    const game = await setup({ result: { earned: EARNED, record: false, copy: 1, heldItem } });

    expect(game.find('[data-item-badge]')).not.toBeNull();
    expect(snapshotHtml(game.find('[data-held-item]')!)).toMatchSnapshot();
    game.finish();
    await game.settle();
    expect(game.feedback.pop).toHaveBeenCalledWith(game.find('[data-item-badge]'));
    expect(game.find('[data-bar]')!.style.animationDuration).toBe('3000ms');
  });

  it('tells what an item the trainer already had pays', async () => {
    await loadHeldItems();
    const heldItem = { id: 'light-ball', money: 5000 };
    const game = await setup({ result: { earned: EARNED, record: false, copy: 1, heldItem } });

    expect(game.find('[data-held-name]')!.textContent).toContain('Light Ball');
    expect(game.find('[data-held-note]')!.textContent).toContain('₽5,000');
    expect(game.find('[data-held-rare]')).toBeNull();
  });

  it('says nothing of an item when it held none', async () => {
    const game = await setup();
    expect(game.find('[data-item-badge]')).toBeNull();
    expect(game.find('[data-held-item]')).toBeNull();
  });

  it('tells of the arcade game, its cap and a new record', async () => {
    const earned = { pokedollars: 0, shinyTokens: 0, firstCaptureBonus: 0, arcade: true };
    const game = await setup({ mode: 'arcade', result: { earned, record: true, copy: null } });
    game.finish();
    await game.settle();

    expect(game.find('[data-capped]')!.textContent).toContain('500');
    expect(game.sounds()).toContain('record');
    expect(game.feedback.sparks).toHaveBeenCalled();
    expect(snapshotHtml(game.find('[data-card]')!)).toMatchSnapshot();
  });

  it('lets the one that got away leave, and counts down to the next one in the story', async () => {
    const game = await setup({ closing: 'fled', result: null });
    expect(game.animator.play).not.toHaveBeenCalled();

    await game.wait(1100);
    expect(game.sounds()).toEqual(['fled']);
    await game.wait(600);
    expect(game.encounter.settle).toHaveBeenCalled();
    expect(game.find('[data-bar]')!.style.animationDuration).toBe('1800ms');

    await game.wait(1800);
    expect(game.encounter.advance).toHaveBeenCalledTimes(1);
  });

  it('ends the arcade game a moment after the escape, without bringing another one', async () => {
    const game = await setup({ closing: 'fled', mode: 'arcade', result: null });

    await game.wait(1900);

    expect(game.sounds()).toEqual(['fled', 'pop']);
    expect(game.encounter.settle).toHaveBeenCalled();
    expect(game.find('[data-bar]')).toBeNull();
    await game.wait(5000);
    expect(game.encounter.advance).not.toHaveBeenCalled();
  });

  it('forgets what was pending when the minigame is left', async () => {
    const game = await setup();

    game.fixture.destroy();
    await game.wait(5000);

    expect(game.run.stop).toHaveBeenCalled();
    expect(game.encounter.advance).not.toHaveBeenCalled();
  });
});
