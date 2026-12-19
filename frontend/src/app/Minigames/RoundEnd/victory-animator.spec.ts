import { TestBed } from '@angular/core/testing';
import { gsap } from 'gsap';
import { CONFETTI } from '../../shared/Feedback/effects-tokens';
import { CALM_MOTION, NO_MOTION } from '../../shared/reduced-motion';
import { SoundService } from '../../sound/sound.service';
import { Rarity } from '../rarity';
import { CELEBRATIONS, VictoryAnimator, VictoryStage } from './victory-animator';

/** A busy CI runner, measuring coverage, takes several times longer than usual */
const SLOW_TEST = 20_000;

describe('VictoryAnimator', () => {
  afterEach(() => {
    gsap.globalTimeline.timeScale(1);
    gsap.globalTimeline.clear();
    document.body.innerHTML = '';
  });

  function setup({ calm = false, still = false } = {}) {
    const confetti = { fire: vi.fn(), clear: vi.fn(), textShape: vi.fn() };
    const sound = { play: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: CONFETTI, useValue: confetti },
        { provide: SoundService, useValue: sound },
        { provide: CALM_MOTION, useValue: () => calm },
        { provide: NO_MOTION, useValue: () => still },
      ],
    });
    const element = () => document.body.appendChild(document.createElement('div'));
    const stage: VictoryStage = {
      scene: element(),
      overlay: element(),
      mon: element(),
      rays: element(),
      stamp: element(),
      card: element(),
      wallet: element(),
    };
    const hooks = { reveal: vi.fn(), coin: vi.fn(), cardShown: vi.fn() };
    const animator = TestBed.inject(VictoryAnimator);
    const play = (rarity: Rarity) => animator.play(stage, rarity, hooks);
    const sounds = () => sound.play.mock.calls.map(([effect]) => effect as string);
    const coins = () => document.querySelectorAll('.dp-coin').length;
    return { stage, hooks, confetti, play, sounds, coins };
  }

  it('lasts longer and pays more coins the rarer the Pokémon', () => {
    expect(CELEBRATIONS).toMatchSnapshot();
  });

  it(
    'reveals, stamps, pays coin by coin and shows the card',
    async () => {
      const { stage, hooks, confetti, play, sounds, coins } = setup();
      gsap.globalTimeline.timeScale(20);

      await play('uncommon').done;

      expect(hooks.reveal).toHaveBeenCalledTimes(1);
      expect(hooks.cardShown).toHaveBeenCalledTimes(1);
      expect(hooks.coin.mock.calls.map(([coin]) => coin)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
      expect(sounds().slice(0, 3)).toEqual(['jPoco', 'stamp', 'tin']);
      expect(confetti.fire).toHaveBeenCalled();
      expect(stage.card.style.opacity).toBe('1');
      expect(coins()).toBe(0);
    },
    SLOW_TEST,
  );

  it(
    'darkens the scene and throws confetti from the sides for a legendary one',
    async () => {
      const { confetti, play, sounds } = setup();
      gsap.globalTimeline.timeScale(20);

      await play('legendary').done;

      expect(sounds()[0]).toBe('jLeg');
      expect(confetti.fire.mock.calls.length).toBeGreaterThan(2);
    },
    SLOW_TEST,
  );

  it('jumps to the end without any more sounds when skipped', async () => {
    const { stage, hooks, play, sounds, coins } = setup();
    const run = play('rare');

    run.skip();
    run.skip();
    await run.done;

    expect(sounds()).toEqual([]);
    expect(hooks.coin).toHaveBeenCalledTimes(12);
    expect(stage.card.style.opacity).toBe('1');
    expect(coins()).toBe(0);
  });

  it(
    'neither shakes, spins the beams nor throws confetti with calm motion',
    async () => {
      const { stage, confetti, play, coins } = setup({ calm: true });
      gsap.globalTimeline.timeScale(20);

      await play('rare').done;

      expect(confetti.fire).not.toHaveBeenCalled();
      expect(gsap.getProperty(stage.scene, 'y')).toBe(0);
      expect(gsap.getProperty(stage.rays!, 'rotation')).toBe(0);
      expect(coins()).toBe(0);
    },
    SLOW_TEST,
  );

  it('shows the outcome at once, with its fanfare, without motion', async () => {
    const { hooks, play, sounds } = setup({ calm: true, still: true });

    await play('common').done;

    expect(sounds()).toEqual(['caught']);
    expect(hooks.reveal).toHaveBeenCalled();
    expect(hooks.coin).toHaveBeenCalledTimes(5);
  });

  it('takes its coins away when the minigame is left', () => {
    const { play, coins } = setup();
    const run = play('common');

    run.stop();

    expect(coins()).toBe(0);
  });
});
