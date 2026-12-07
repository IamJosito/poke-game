import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { BallDefinition } from '../balls/ball.model';
import { snapshotHtml } from '../../../testing/html';
import { BALLS, DEFAULT_BALL } from '../balls/ball-catalog';
import { BallDialogComponent } from './ball-dialog';
import { CaptureAnimator } from '../capture-animator';

describe('BallDialogComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup(
    counts: ReadonlyMap<string, number> | null = null,
    balls: readonly BallDefinition[] = BALLS,
  ) {
    const move = () => Promise.resolve();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: CaptureAnimator,
          useValue: { offset: () => ({ x: 0, y: 0 }), fly: move, absorb: move, clear: () => null },
        },
      ],
    });
    const fixture = TestBed.createComponent(BallDialogComponent);
    fixture.componentRef.setInput('balls', balls);
    fixture.componentRef.setInput('selected', DEFAULT_BALL);
    fixture.componentRef.setInput('counts', counts);
    const chosen = vi.fn();
    const closed = vi.fn();
    fixture.componentInstance.chosen.subscribe(chosen);
    fixture.componentInstance.closed.subscribe(closed);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const options = () => [...element.querySelectorAll<HTMLButtonElement>('[data-select]')];
    const card = (index: number) => options()[index].closest('li')!;
    const left = (name: string) =>
      options()
        .find((o) => o.textContent!.includes(name))!
        .closest('li')!
        .querySelector('[data-left]')
        ?.textContent?.trim();
    return { fixture, element, options, card, left, chosen, closed };
  }

  it('offers every ball of the trainer, with the one in hand pressed', async () => {
    const { element, options, left } = await setup();

    expect(options()).toHaveLength(BALLS.length);
    expect(options()[0].getAttribute('aria-pressed')).toBe('true');
    expect(left('Master Ball')).toBeUndefined();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('shows how many of each ball are left', async () => {
    const { left } = await setup(new Map([['great-ball', 3]]));

    expect(left('Great Ball')).toBe('×3 left');
    expect(left('Master Ball')).toBe('×0 left');
  });

  it('shows a pill with an icon for each effect of the throw, the same for every ball', async () => {
    const { card } = await setup();
    const pills = (index: number) =>
      [...card(index).querySelectorAll('[data-effect]')].map((pill) => [
        /effect-(flight|trail|impact|burst)/.exec(pill.className)?.[1],
        pill.querySelector('svg')?.getAttribute('data-icon'),
        pill.textContent!.trim(),
      ]);

    expect(pills(0)).toEqual([
      ['flight', 'rainbow', 'Arc'],
      ['trail', 'meteor', 'Trail'],
      ['impact', 'lightbulb', 'Flash'],
      ['burst', 'circle', 'Fountain'],
    ]);
    expect(pills(3)).toEqual(pills(0));
  });

  it('explains an effect in its own tooltip, without choosing the ball', async () => {
    const { fixture, element, card, chosen } = await setup();
    const pill = card(0).querySelectorAll<HTMLButtonElement>('[data-effect]')[2];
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

  it('opens the info on the effect of a pill, with the basic ball as the example', async () => {
    const { fixture, element, options, card, chosen } = await setup();

    card(1).querySelectorAll<HTMLButtonElement>('[data-effect]')[2].click();
    await fixture.whenStable();

    expect(options()).toHaveLength(0);
    expect(element.querySelector('[data-tab="info"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(element.querySelector('[data-example-ball]')!.textContent!.trim()).toBe(
      'Example with Poké Ball',
    );
    expect(
      element.querySelector('.effect-entry[aria-pressed="true"] strong')!.textContent,
    ).toContain('Flash');
    expect(chosen).not.toHaveBeenCalled();

    element.querySelector<HTMLButtonElement>('[data-tab="balls"]')!.click();
    await fixture.whenStable();
    expect(options()).toHaveLength(BALLS.length);
  });

  it('keeps in the info the effects of the balls offered once, after they are spent', async () => {
    const master = BALLS.find(({ name }) => name === 'master-ball')!;
    const entries = (element: HTMLElement) =>
      [...element.querySelectorAll('.effect-entry strong')].map((name) => name.textContent!.trim());
    const first = await setup(null, [master]);
    first.fixture.destroy();
    TestBed.resetTestingModule();

    const { fixture, element } = await setup(null, [DEFAULT_BALL]);
    element.querySelector<HTMLButtonElement>('[data-tab="info"]')!.click();
    await fixture.whenStable();

    expect(entries(element)).toEqual([
      'Arc',
      'Corkscrew',
      'Trail',
      'Flash',
      'Implosion',
      'Fountain',
      'Whirl',
    ]);
    expect(element.querySelector('[data-collected]')).not.toBeNull();
  });

  it('sends to the shop when there is no ball to choose', async () => {
    const { element, options } = await setup(new Map(), []);

    expect(options()).toHaveLength(0);
    const link = element.querySelector('[data-dialog-to-shop]')!;
    expect(link.getAttribute('href')).toBe('/shop');
    expect(link.textContent!.trim()).toBe('Go to the shop');
    expect(snapshotHtml(element.querySelector('[data-no-balls]')!)).toMatchSnapshot();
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
