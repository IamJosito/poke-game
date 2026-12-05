import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../../testing/html';
import { BALLS, DEFAULT_BALL } from '../balls/ball-catalog';
import { CaptureContext } from '../balls/ball.model';
import { BallDialogComponent } from './ball-dialog';
import { CaptureAnimator } from '../capture-animator';

const CONTEXT: CaptureContext = {
  pokemonId: 19,
  types: ['normal'],
  weightKilograms: 3.5,
  baseSpeed: 72,
  baseStatTotal: 253,
  femaleRatio: 0.5,
  familyCaught: false,
  caughtCount: 0,
  throwNumber: 1,
  hour: 12,
};

describe('BallDialogComponent', () => {
  async function setup(context: CaptureContext | null = null) {
    const move = () => Promise.resolve();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: CaptureAnimator,
          useValue: { offset: () => ({ x: 0, y: 0 }), fly: move, absorb: move, clear: () => null },
        },
      ],
    });
    const fixture = TestBed.createComponent(BallDialogComponent);
    fixture.componentRef.setInput('balls', BALLS);
    fixture.componentRef.setInput('selected', DEFAULT_BALL);
    fixture.componentRef.setInput('context', context);
    const chosen = vi.fn();
    const closed = vi.fn();
    fixture.componentInstance.chosen.subscribe(chosen);
    fixture.componentInstance.closed.subscribe(closed);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const options = () => [...element.querySelectorAll<HTMLButtonElement>('[data-select]')];
    const card = (index: number) => options()[index].closest('li')!;
    const power = (name: string) =>
      options()
        .find((o) => o.textContent!.includes(name))!
        .closest('li')!
        .querySelector('[data-power]')
        ?.textContent?.trim();
    return { fixture, element, options, card, power, chosen, closed };
  }

  it('offers every ball of the trainer, with the one in hand pressed', async () => {
    const { element, options, power } = await setup();

    expect(options()).toHaveLength(BALLS.length);
    expect(options()[0].getAttribute('aria-pressed')).toBe('true');
    expect(power('Master Ball')).toBeUndefined();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('shows how strong each ball is against the pokemon', async () => {
    const { power } = await setup(CONTEXT);

    expect(power('Master Ball')).toBe('Sure catch');
    expect(power('Safari Ball')).toBe('Power ×2');
    expect(power('Nest Ball')).toBe('Power ×3.47');
  });

  it('shows a pill with an icon for each effect of the throw, coloured by its kind', async () => {
    const { card } = await setup();
    const pills = (index: number) =>
      [...card(index).querySelectorAll('[data-effect]')].map((pill) => [
        /effect-(flight|trail|impact|burst)/.exec(pill.className)?.[1],
        pill.querySelector('svg')?.getAttribute('data-icon'),
        pill.textContent!.trim(),
      ]);

    expect(pills(0)).toEqual([
      ['flight', 'rainbow', 'Arc'],
      ['impact', 'lightbulb', 'Flash'],
      ['burst', 'circle', 'Fountain'],
    ]);
    expect(pills(3)).toEqual([
      ['flight', 'tornado', 'Corkscrew'],
      ['trail', 'meteor', 'Trail'],
      ['impact', 'down-left-and-up-right-to-center', 'Implosion'],
      ['burst', 'star', 'Whirl'],
    ]);
  });

  it('explains an effect in its own tooltip, without choosing the ball', async () => {
    const { fixture, element, card, chosen } = await setup();
    const pill = card(0).querySelectorAll<HTMLButtonElement>('[data-effect]')[1];
    const tooltip = () => element.querySelector<HTMLElement>('app-effect-tooltip');
    const send = async (target: Element, type: string) => {
      target.dispatchEvent(new Event(type));
      await fixture.whenStable();
    };
    expect(tooltip()).toBeNull();

    await send(pill, 'mouseenter');
    expect(tooltip()!.getAttribute('role')).toBe('tooltip');
    expect(tooltip()!.classList).toContain('effect-impact');
    expect(pill.getAttribute('aria-describedby')).toBe(tooltip()!.id);
    expect(snapshotHtml(tooltip()!)).toMatchSnapshot();
    await send(pill, 'mouseleave');
    expect(tooltip()).toBeNull();

    await send(pill, 'focus');
    expect(tooltip()).not.toBeNull();
    await send(element.querySelector('dialog')!, 'scroll');
    expect(tooltip()).toBeNull();
    await send(pill, 'focus');
    await send(pill, 'blur');
    expect(tooltip()).toBeNull();
    expect(chosen).not.toHaveBeenCalled();
  });

  it('opens the info on the effect of a pill, with that ball as the example', async () => {
    const { fixture, element, options, card, chosen } = await setup();

    card(1).querySelectorAll<HTMLButtonElement>('[data-effect]')[1].click();
    await fixture.whenStable();

    expect(options()).toHaveLength(0);
    expect(element.querySelector('[data-tab="info"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(element.querySelector('[data-example-ball]')!.textContent!.trim()).toBe(
      `Example with ${BALLS[1].label.en}`,
    );
    expect(
      element.querySelector('.effect-entry[aria-pressed="true"] strong')!.textContent,
    ).toContain('Shockwave');
    expect(chosen).not.toHaveBeenCalled();

    element.querySelector<HTMLButtonElement>('[data-tab="balls"]')!.click();
    await fixture.whenStable();
    expect(options()).toHaveLength(BALLS.length);
  });

  it('keeps the character of a particle that Font Awesome cannot draw', async () => {
    const { element } = await setup();
    const glyphs = [...element.querySelectorAll('[data-effect] [aria-hidden="true"]')]
      .filter((symbol) => !symbol.querySelector('svg'))
      .map((symbol) => symbol.textContent!.trim());

    expect(glyphs).toEqual(['🕸', '🫧']);
  });

  it('closes with a click outside, but not with one inside', async () => {
    const { element, closed } = await setup();
    const dialog = element.querySelector('dialog')!;
    vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue({
      left: 100,
      right: 300,
      top: 100,
      bottom: 300,
    } as DOMRect);
    const mouse = (target: Element, type: string, clientX: number, clientY: number) =>
      target.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX, clientY }));
    const click = (target: Element, x: number, y: number) => {
      mouse(target, 'pointerdown', x, y);
      mouse(target, 'click', x, y);
    };

    // On its frame, and on something it contains
    click(dialog, 110, 110);
    click(element.querySelector('h2')!, 150, 150);
    // A drag that starts inside and ends on the backdrop
    mouse(dialog, 'pointerdown', 150, 150);
    mouse(dialog, 'click', 50, 50);
    expect(closed).not.toHaveBeenCalled();

    for (const [x, y] of [
      [50, 200],
      [350, 200],
      [200, 50],
      [200, 350],
    ]) {
      click(dialog, x, y);
    }
    expect(closed).toHaveBeenCalledTimes(4);
  });

  it('chooses a ball, or closes with the button or Escape', async () => {
    const { element, options, chosen, closed } = await setup();

    options()[1].click();
    expect(chosen).toHaveBeenCalledWith(BALLS[1]);

    element.querySelector<HTMLButtonElement>('[data-close]')!.click();
    const escape = new Event('cancel', { cancelable: true });
    element.querySelector('dialog')!.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    expect(closed).toHaveBeenCalledTimes(2);
  });
});
