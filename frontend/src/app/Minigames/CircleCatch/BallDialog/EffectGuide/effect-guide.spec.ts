import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../../../testing/html';
import { BALLS } from '../../balls/ball-catalog';
import { CaptureAnimator, REDUCED_MOTION } from '../../capture-animator';
import { FLIGHT_PATHS } from '../../throw-physics';
import { effectGuide } from '../ball-effects';
import { EffectGuideComponent } from './effect-guide';

describe('EffectGuideComponent', () => {
  async function setup(reducedMotion = false) {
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
        { provide: CaptureAnimator, useValue: animator },
        { provide: REDUCED_MOTION, useValue: () => reducedMotion },
      ],
    });
    const fixture = TestBed.createComponent(EffectGuideComponent);
    fixture.componentRef.setInput('balls', BALLS);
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

  it('lists every effect of the balls by kind', async () => {
    const groups = effectGuide(BALLS);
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

  it('gives each kind its own colour class', async () => {
    const { element } = await setup();
    const tints = [...element.querySelectorAll('section')].map(({ classList }) =>
      [...classList].find((name) => name.startsWith('effect-')),
    );

    expect(tints).toEqual(['effect-flight', 'effect-trail', 'effect-impact', 'effect-burst']);
  });

  it('plays each example up to the part it explains', async () => {
    const { element, animator, entry, press } = await setup();
    // The first throw is shown at once
    expect(animator.fly).toHaveBeenCalledTimes(1);
    expect(animator.absorb).not.toHaveBeenCalled();

    await press(entry('Trail'));
    expect(animator.fly.mock.calls.at(-1)![1]).toMatchObject({ trail: true });
    expect(animator.absorb).not.toHaveBeenCalled();

    await press(entry('Quake'));
    expect(animator.fly.mock.calls.at(-1)![1]).toMatchObject({ impact: 'quake', trail: false });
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

  it('says why nothing moves when the system asks for less motion', async () => {
    const { element } = await setup(true);

    expect(element.querySelector('[data-still]')!.textContent).toContain('less motion');
  });
});
