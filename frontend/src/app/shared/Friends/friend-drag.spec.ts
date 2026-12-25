import { FriendDrag, HOLD_MS } from './friend-drag';

describe('FriendDrag', () => {
  let frames: FrameRequestCallback[];

  beforeEach(() => {
    vi.useFakeTimers();
    frames = [];
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
      frames.push(callback),
    );
    vi.stubGlobal('cancelAnimationFrame', () => (frames = []));
  });

  afterEach(() => {
    // In this order: the frames stubbed were those of the fake timers, which would stay otherwise
    vi.unstubAllGlobals();
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  function setup() {
    document.body.innerHTML =
      '<div id="panel"><div id="list"><section data-group="6"><b></b></section></div></div>';
    const panel = document.querySelector<HTMLElement>('#panel')!;
    const list = document.querySelector<HTMLElement>('#list')!;
    const group = document.querySelector('b')!;
    vi.spyOn(panel, 'getBoundingClientRect').mockReturnValue({ left: 900, top: 60 } as DOMRect);
    vi.spyOn(list, 'getBoundingClientRect').mockReturnValue({ top: 300, bottom: 700 } as DOMRect);
    const under = vi.fn((): Element | null => group);
    document.elementFromPoint = under;
    const dropped = vi.fn();
    const drag = new FriendDrag({ panel: () => panel, list: () => list, dropped });
    const pointer = (type: string, x: number, y: number, more: object = {}) =>
      Object.assign(new MouseEvent(type, { clientX: x, clientY: y }), {
        pointerId: 1,
        pointerType: 'touch',
        ...more,
      }) as unknown as PointerEvent;
    const send = (type: string, x: number, y: number, more?: object) =>
      window.dispatchEvent(pointer(type, x, y, more));
    return { drag, list, under, dropped, pointer, send };
  }

  it('picks a friend up after holding them, and lets go over a group', () => {
    const { drag, dropped, pointer, send } = setup();
    drag.press(pointer('pointerdown', 950, 400), 2);
    vi.advanceTimersByTime(HOLD_MS - 1);
    // A finger always moves a little
    send('pointermove', 953, 402);
    expect(drag.at()).toBeNull();
    vi.advanceTimersByTime(1);
    expect(drag.at()).toEqual({ friendId: 2, over: '6', x: 53, y: 342 });

    // Another finger does nothing
    send('pointermove', 0, 0, { pointerId: 2 });
    send('pointerup', 0, 0, { pointerId: 2 });
    send('pointermove', 960, 410);
    expect(drag.at()).toMatchObject({ x: 60, y: 350 });
    send('pointerup', 960, 410);
    expect(dropped).toHaveBeenCalledExactlyOnceWith(2, '6');
    expect(drag.at()).toBeNull();
  });

  it('is a scroll when the finger moves first, and nothing when it is a tap', () => {
    const { drag, dropped, pointer, send } = setup();
    drag.press(pointer('pointerdown', 950, 400), 2);
    send('pointermove', 950, 420);
    vi.advanceTimersByTime(HOLD_MS);
    expect(drag.at()).toBeNull();

    drag.press(pointer('pointerdown', 950, 400), 2);
    send('pointerup', 950, 400);
    vi.advanceTimersByTime(HOLD_MS);
    expect(drag.at()).toBeNull();

    drag.press(pointer('pointerdown', 950, 400), 2);
    send('pointercancel', 950, 400);
    vi.advanceTimersByTime(HOLD_MS);
    expect(drag.at()).toBeNull();
    expect(dropped).not.toHaveBeenCalled();
  });

  it('drags with the main button of a mouse as soon as it moves, and nowhere changes nothing', () => {
    const { drag, under, dropped, pointer, send } = setup();
    const mouse = { pointerType: 'mouse' };
    const right = new MouseEvent('pointerdown', { button: 2 }) as PointerEvent;
    drag.press(right, 2);
    send('pointermove', 990, 400, mouse);
    expect(drag.at()).toBeNull();

    drag.press(pointer('pointerdown', 950, 400, mouse), 2);
    send('pointermove', 953, 400, mouse);
    expect(drag.at()).toBeNull();
    under.mockReturnValue(null);
    send('pointermove', 300, 400, mouse);
    expect(drag.at()).toMatchObject({ over: null });
    send('pointerup', 300, 400, mouse);
    expect(dropped).not.toHaveBeenCalled();
  });

  it('swallows only the click of letting go', () => {
    const { drag, pointer, send } = setup();
    const clicked = vi.fn();
    document.body.addEventListener('click', clicked);
    drag.press(pointer('pointerdown', 950, 400), 2);
    vi.advanceTimersByTime(HOLD_MS);
    send('pointerup', 950, 400);
    document.body.click();
    expect(clicked).not.toHaveBeenCalled();
    document.body.click();
    expect(clicked).toHaveBeenCalledTimes(1);

    // Without a click of its own, the next one of the player counts
    drag.press(pointer('pointerdown', 950, 400), 2);
    vi.advanceTimersByTime(HOLD_MS);
    send('pointerup', 950, 400);
    vi.advanceTimersByTime(100);
    document.body.click();
    expect(clicked).toHaveBeenCalledTimes(2);
    document.body.removeEventListener('click', clicked);
  });

  it('scrolls the list close to its ends', () => {
    const { drag, list, pointer, send } = setup();
    list.scrollTop = 100;
    drag.press(pointer('pointerdown', 950, 500), 2);
    vi.advanceTimersByTime(HOLD_MS);
    const frame = () => frames.splice(0).forEach((callback) => callback(0));
    frame();
    expect(list.scrollTop).toBe(100);
    send('pointermove', 950, 695);
    frame();
    expect(list.scrollTop).toBeCloseTo(109.75);
    send('pointermove', 950, 100);
    frame();
    expect(list.scrollTop).toBeCloseTo(97.75);

    drag.stop();
    expect(frames).toEqual([]);
  });

  it('keeps the browser from scrolling or opening its menu under the finger', () => {
    const { drag, pointer } = setup();
    const touch = () => new Event('touchmove', { cancelable: true });
    const menu = () => new Event('contextmenu', { cancelable: true });
    const before = [touch(), menu()];
    drag.onTouchMove(before[0]);
    drag.onContextMenu(before[1]);
    expect(before.map((event) => event.defaultPrevented)).toEqual([false, false]);

    drag.press(pointer('pointerdown', 950, 400), 2);
    vi.advanceTimersByTime(HOLD_MS);
    const during = [touch(), menu()];
    drag.onTouchMove(during[0]);
    drag.onContextMenu(during[1]);
    expect(during.map((event) => event.defaultPrevented)).toEqual([true, true]);
  });
});
