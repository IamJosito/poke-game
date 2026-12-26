import { gsap } from 'gsap';
import type { FieldLoop } from '../../../sound/field-sounds';
import { fakeCanvas } from '../../../testing/fake-canvas';
import { playAt } from '../../game-speed';
import { frameAt, SCENERY } from './frame';
import { FieldEffect, FieldSlot, OwnField } from './own-field';
import { SCENERIES } from './scenery';

const IDS = Object.keys(SCENERIES) as FieldEffect['id'][];
const TERRAINS = ['electric', 'grassy', 'misty', 'psychic'];
const ROOMS = ['gravity', 'wonder-room', 'magic-room', 'trick-room'];
const slotOf = (id: string): FieldSlot =>
  ROOMS.includes(id) ? (id as FieldSlot) : TERRAINS.includes(id) ? 'terrain' : 'weather';

describe('OwnField', () => {
  let canvas: ReturnType<typeof fakeCanvas>;
  let start: number;

  beforeEach(() => {
    canvas = fakeCanvas();
    // GSAP's clock is moved by hand. It may be asleep, and would jump as the first animation wakes it
    gsap.ticker.wake();
    gsap.updateRoot(gsap.ticker.time);
    gsap.ticker.remove(gsap.updateRoot);
    start = gsap.ticker.time;
  });

  afterEach(() => {
    playAt(1);
    gsap.ticker.add(gsap.updateRoot);
    gsap.globalTimeline.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  function setup({ width = 1024, height = 476, still = (): boolean => false } = {}) {
    const root = document.body.appendChild(document.createElement('div'));
    const size = { width, height };
    Object.defineProperty(root, 'clientWidth', { get: () => size.width });
    Object.defineProperty(root, 'clientHeight', { get: () => size.height });
    const loops: { sound: string; levels: number[]; stop: FieldLoop['stop'] }[] = [];
    const sound = vi.fn();
    const field = new OwnField(root, {
      still,
      sound,
      loop: (name) => {
        const loop = { sound: name, levels: [] as number[], stop: vi.fn() };
        loops.push(loop);
        return { level: (value) => void loop.levels.push(value), stop: loop.stop };
      },
    });
    return { root, size, field, loops, sound, layers: () => root.querySelectorAll('.own-field') };
  }

  /** Lets [seconds] of real time go by, at 60 frames a second */
  function pass(seconds: number) {
    const until = gsap.ticker.time + seconds;
    while (gsap.ticker.time < until - 1e-9) {
      gsap.ticker.time = Math.min(until, gsap.ticker.time + 1 / 60);
      gsap.updateRoot(gsap.ticker.time);
    }
  }

  it.each([1, 1.5, 2].flatMap((speed) => IDS.map((id) => [id, speed] as const)))(
    '%s comes, stays and leaves with its sounds, at x%s',
    (id, speed) => {
      playAt(speed);
      const wrong: string[] = [];
      const { root, field, loops, sound, layers } = setup();
      const slot = slotOf(id);
      field.set(slot, { id, starting: true });
      pass(0.45 / speed);
      const halfway = loops[0].levels.at(-1)!;
      pass(0.6 / speed);
      const whole = loops[0].levels.at(-1)!;
      pass(3);
      if (Math.abs(halfway - 0.5) > 0.06 || whole !== 1 || loops[0].levels.at(-1) !== 1) {
        wrong.push(`${id} comes with ${halfway} and ${whole}`);
      }
      if (sound.mock.calls.flat().join() !== SCENERIES[id].sounds.map(([, it]) => it).join()) {
        wrong.push(`${id} sounds like ${sound.mock.calls}`);
      }
      if (layers().length !== 6) {
        wrong.push(`${id} has ${layers().length} layers`);
      }
      field.set(slot, { id, ending: true });
      pass(0.7 / speed);
      if (!layers().length) {
        wrong.push(`${id} leaves too soon`);
      }
      pass(0.2 / speed);
      if (root.childElementCount || !vi.mocked(loops[0].stop).mock.calls.length) {
        wrong.push(`${id} leaves something behind`);
      }
      expect(wrong).toEqual([]);
      expect(canvas.wrong).toEqual([]);
      expect(canvas.drawn()).toBeGreaterThan(100);
      expect(gsap.globalTimeline.getChildren()).toEqual([]);
      expect(gsap.ticker.time).toBeGreaterThan(start);
    },
  );

  it('is already there, and quiet on arrival, when the battle had it', () => {
    const { field, loops, sound, layers } = setup();
    field.set('weather', { id: 'rain' });
    expect(loops.map((loop) => [loop.sound, loop.levels])).toEqual([['fieldRain', [1]]]);
    pass(1);
    expect(sound).not.toHaveBeenCalled();
    // The same one with a turn less changes nothing
    field.set('weather', { id: 'rain' });
    expect(loops).toHaveLength(1);
    expect([...layers()].map((it) => (it as HTMLElement).style.zIndex)).toEqual([
      '1',
      '1',
      '1',
      '2',
      '2',
      '2',
    ]);
    field.close();
  });

  it('gives way to the next weather, with the terrain on the same layers', () => {
    const { root, field, loops, layers } = setup();
    field.set('terrain', { id: 'grassy' });
    field.set('weather', { id: 'rain' });
    field.set('weather', { id: 'sun', starting: true });
    pass(0.4);
    expect(layers()).toHaveLength(6);
    expect(loops[1].levels.at(-1)).toBeCloseTo(0.5, 1);
    expect(loops[2].levels.at(-1)).toBeCloseTo(0.44, 1);
    pass(1);
    expect(loops[1].stop).toHaveBeenCalled();
    expect(loops[0].stop).not.toHaveBeenCalled();
    field.close();
    expect(root.childElementCount).toBe(0);
    expect(loops.every(({ stop }) => vi.mocked(stop).mock.calls.length === 1)).toBe(true);
  });

  it('keeps several rooms at once, over the weather and the terrain', () => {
    const { field, loops } = setup();
    const order: string[] = [];
    for (const id of ['trick-room', 'gravity', 'rain', 'misty'] as const) {
      const { draw } = SCENERIES[id];
      vi.spyOn(SCENERIES[id], 'draw').mockImplementation((...args) => {
        order.push(id);
        draw(...args);
      });
      field.set(slotOf(id), { id });
    }
    order.length = 0;
    pass(0.1);
    expect(order.slice(0, 4)).toEqual(['misty', 'rain', 'trick-room', 'gravity']);
    field.set('trick-room', null);
    pass(1);
    expect(loops.map(({ stop }) => vi.mocked(stop).mock.calls.length)).toEqual([1, 0, 0, 0]);
    field.close();
  });

  it('draws 30 pictures a second at any speed, away from the frames of a move', () => {
    playAt(2);
    const { root, field } = setup();
    const drawn = vi.spyOn(SCENERIES.snow, 'draw');
    field.set('weather', { id: 'snow' });
    pass(1);
    // Its two sides take turns
    expect(drawn.mock.calls.length).toBeGreaterThan(55);
    drawn.mockClear();
    root.appendChild(document.createElement('canvas')).className = 'own-front';
    pass(1);
    expect(drawn.mock.calls.length).toBeGreaterThan(27);
    expect(drawn.mock.calls.length).toBeLessThan(34);
    field.close();
  });

  it('draws nothing while the page is hidden, nor when nothing may move', () => {
    let still = false;
    const { field, loops, layers } = setup({ still: () => still });
    field.set('weather', { id: 'rain', starting: true });
    pass(0.2);
    const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    const before = canvas.drawn();
    pass(1);
    expect(canvas.drawn()).toBe(before);
    hidden.mockReturnValue('visible');
    still = true;
    pass(0.2);
    expect(layers()).toHaveLength(0);
    expect(loops[0].levels.at(-1)).toBe(1);
    still = false;
    pass(0.2);
    expect(layers()).toHaveLength(6);
    field.close();
  });

  it('covers the scene of a phone and follows the size of the window', () => {
    const { field, size, root } = setup({ width: 360, height: 490 });
    field.set('weather', { id: 'extremeSun' });
    field.set('terrain', { id: 'misty' });
    const canvases = () =>
      [...root.querySelectorAll('canvas')].map(({ width, height }) => [width, height]);
    expect(canvases()).toEqual([
      [180, 245],
      [180, 245],
      [34, 46],
    ]);
    size.width = 1024;
    size.height = 476;
    pass(0.1);
    expect(canvases()[0]).toEqual([342, 159]);
    expect(canvas.wrong).toEqual([]);
    field.close();
  });

  it('never runs out, however long it lasts', () => {
    for (const id of IDS) {
      const s = frameAt(() => undefined, 0, SCENERY);
      SCENERIES[id].draw(3600, 1, s);
      expect(s.wash?.[1]).toBeGreaterThan(0.05);
    }
  });
});
