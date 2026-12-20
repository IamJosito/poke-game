import { TestBed } from '@angular/core/testing';
import { gsap } from 'gsap';
import { setGameSpeed } from '../../testing/game-speed';
import { snapshotHtml } from '../../testing/html';
import { CALM_MOTION, NO_MOTION } from '../reduced-motion';
import { CONFETTI, VIBRATE } from './effects-tokens';
import { FeedbackService } from './feedback.service';

describe('FeedbackService', () => {
  afterEach(() => {
    gsap.globalTimeline.clear();
    document.body.innerHTML = '';
  });

  function setup({ calm = false, still = false } = {}) {
    const confetti = { fire: vi.fn(), clear: vi.fn(), textShape: vi.fn() };
    const vibrate = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        { provide: CONFETTI, useValue: confetti },
        { provide: VIBRATE, useValue: vibrate },
        { provide: CALM_MOTION, useValue: () => calm },
        { provide: NO_MOTION, useValue: () => still },
      ],
    });
    const element = document.body.appendChild(document.createElement('div'));
    const tweens = () => gsap.globalTimeline.getChildren(true, true, true).length;
    return { feedback: TestBed.inject(FeedbackService), confetti, vibrate, element, tweens };
  }

  it('moves, flashes, buzzes and throws sparks', () => {
    const { feedback, confetti, vibrate, element, tweens } = setup();

    feedback.hitStop(element);
    feedback.shake(element);
    feedback.flash(element);
    feedback.pop(element);
    feedback.sparks(element, ['#ffffff'], 26, 'star');
    feedback.vibrate([30]);

    expect(tweens()).toBeGreaterThan(3);
    expect(confetti.fire.mock.calls[0][0]).toMatchObject({ particleCount: 26, shapes: ['star'] });
    expect(vibrate).toHaveBeenCalledWith([30]);
  });

  it('floats words that go away once they have risen', () => {
    const { feedback, element } = setup();

    feedback.float(element, 'So close!', 'gold');
    expect(snapshotHtml(element)).toMatchSnapshot();

    gsap.globalTimeline.getChildren(false).forEach((tween) => tween.progress(1));
    expect(element.children).toHaveLength(0);
  });

  it('neither shakes nor throws particles with calm motion', () => {
    const { feedback, confetti, element } = setup({ calm: true });

    feedback.hitStop(element);
    feedback.shake(element);
    feedback.sparks(element, ['#ffffff']);
    expect(element.getAttribute('style')).toBeNull();
    expect(confetti.fire).not.toHaveBeenCalled();

    // The words and the pop only fade
    feedback.pop(element);
    feedback.float(element, 'So close!');
    expect((element.firstElementChild as HTMLElement).style.transform).toBe('');
  });

  it('does not even flash without motion', () => {
    const { feedback, element, tweens } = setup({ calm: true, still: true });

    feedback.flash(element);
    feedback.pop(element);

    expect(tweens()).toBe(0);
  });
});
