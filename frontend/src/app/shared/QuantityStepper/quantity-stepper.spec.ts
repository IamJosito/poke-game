import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../testing/html';
import {
  FASTEST_REPEAT,
  FIRST_REPEAT,
  HOLD_DELAY,
  QuantityStepperComponent,
} from './quantity-stepper';

describe('QuantityStepperComponent', () => {
  afterEach(() => vi.useRealTimers());

  async function setup(value = 5, max = 999, min = 0) {
    const fixture = TestBed.createComponent(QuantityStepperComponent);
    fixture.componentRef.setInput('value', value);
    fixture.componentRef.setInput('max', max);
    fixture.componentRef.setInput('min', min);
    fixture.componentRef.setInput('name', 'Poké Ball');
    const changes: number[] = [];
    // The parent gives the new value back, as the shop does
    fixture.componentInstance.changed.subscribe((units) => {
      changes.push(units);
      fixture.componentRef.setInput('value', units);
    });
    await fixture.whenStable();
    vi.useFakeTimers();
    const element = fixture.nativeElement as HTMLElement;
    const more = element.querySelector<HTMLButtonElement>('[data-more]')!;
    const less = element.querySelector<HTMLButtonElement>('[data-less]')!;
    const pointer = (target: Element, type: string, button = 0) =>
      target.dispatchEvent(new MouseEvent(type, { button, bubbles: true }));
    /** A click of the pointer, which says it came from one */
    const tap = (target: Element) => {
      pointer(target, 'pointerdown');
      pointer(target, 'pointerup');
      target.dispatchEvent(new MouseEvent('click', { detail: 1, bubbles: true }));
    };
    /**
     * Whether a hold is still counting. Only the timer of the component is looked at:
     * `vi.getTimerCount()` also counts those of Angular and of whatever else is running.
     */
    const isCounting = () => fixture.componentInstance['timer'] !== null;
    return { fixture, element, more, less, changes, pointer, tap, isCounting };
  }

  it('changes exactly one unit with a single click, from the pointer or the keyboard', async () => {
    const { element, more, less, changes, tap } = await setup();

    tap(more);
    await vi.advanceTimersByTimeAsync(5000);
    expect(changes).toEqual([6]);

    tap(less);
    // Enter or Space on the button
    more.click();
    expect(changes).toEqual([6, 5, 6]);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('keeps counting while held, faster and faster, and stops when let go', async () => {
    const { more, changes, pointer } = await setup(0);

    pointer(more, 'pointerdown');
    expect(changes).toEqual([1]);
    await vi.advanceTimersByTimeAsync(HOLD_DELAY - 1);
    expect(changes).toEqual([1]);
    await vi.advanceTimersByTimeAsync(1);
    expect(changes).toEqual([1, 2]);
    await vi.advanceTimersByTimeAsync(FIRST_REPEAT);
    expect(changes).toEqual([1, 2, 3]);

    // After a while each unit comes at the fastest pace
    await vi.advanceTimersByTimeAsync(3000);
    const counted = changes.length;
    await vi.advanceTimersByTimeAsync(FASTEST_REPEAT * 10);
    expect(changes.length - counted).toBe(10);

    pointer(more, 'pointerup');
    const held = changes.length;
    await vi.advanceTimersByTimeAsync(5000);
    expect(changes).toHaveLength(held);
    expect(changes).toEqual(changes.map((_, index) => index + 1));
  });

  it('stops when the pointer leaves the button or the browser takes it', async () => {
    const { more, less, changes, pointer } = await setup(50);

    pointer(less, 'pointerdown');
    await vi.advanceTimersByTimeAsync(HOLD_DELAY);
    pointer(less, 'pointerleave');
    await vi.advanceTimersByTimeAsync(5000);
    expect(changes).toEqual([49, 48]);

    pointer(more, 'pointerdown');
    pointer(more, 'pointercancel');
    await vi.advanceTimersByTimeAsync(5000);
    expect(changes).toEqual([49, 48, 49]);
  });

  it('stops at the least and the most', async () => {
    const { more, less, changes, pointer, isCounting } = await setup(3, 5, 1);

    pointer(less, 'pointerdown');
    await vi.advanceTimersByTimeAsync(5000);
    expect(changes).toEqual([2, 1]);
    expect(isCounting()).toBe(false);
    pointer(less, 'pointerup');

    pointer(more, 'pointerdown');
    await vi.advanceTimersByTimeAsync(5000);
    expect(changes).toEqual([2, 1, 2, 3, 4, 5]);
    expect(isCounting()).toBe(false);
  });

  it('ignores other buttons of the mouse, and does not count past the end on a press', async () => {
    const { more, changes, pointer, isCounting } = await setup(5, 5);

    pointer(more, 'pointerdown', 2);
    pointer(more, 'pointerdown');
    await vi.advanceTimersByTimeAsync(5000);

    expect(changes).toEqual([]);
    expect(isCounting()).toBe(false);
  });

  it('forgets the timers when it goes away', async () => {
    const { fixture, more, changes, pointer, isCounting } = await setup();

    pointer(more, 'pointerdown');
    fixture.destroy();
    await vi.advanceTimersByTimeAsync(5000);

    expect(changes).toEqual([6]);
    expect(isCounting()).toBe(false);
  });

  it('takes a typed number within the limits', async () => {
    const { element, changes } = await setup(5, 10);
    const field = element.querySelector<HTMLInputElement>('[data-quantity]')!;

    field.value = '40';
    field.dispatchEvent(new Event('change'));
    field.value = 'abc';
    field.dispatchEvent(new Event('change'));

    expect(changes).toEqual([10]);
    expect(field.value).toBe('10');
  });
});
