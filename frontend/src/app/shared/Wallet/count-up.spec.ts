import { COUNT_MS, countUp } from './count-up';

describe('countUp', () => {
  afterEach(() => vi.useRealTimers());

  it('counts up or down to the new amount, slowing down at the end', () => {
    vi.useFakeTimers();
    const up: number[] = [];
    const down: number[] = [];

    countUp(0, 1000, (value) => up.push(value));
    countUp(500, 200, (value) => down.push(value));
    vi.advanceTimersByTime(COUNT_MS + 100);

    expect(up.at(-1)).toBe(1000);
    expect(down.at(-1)).toBe(200);
    expect(up).toEqual([...up].sort((a, b) => a - b));
    expect(down).toEqual([...down].sort((a, b) => b - a));
    // Most of the way is done in the first half
    expect(up[Math.floor(up.length / 2)]).toBeGreaterThan(500);
  });

  it('stops where it is when asked to', () => {
    vi.useFakeTimers();
    const values: number[] = [];

    const stop = countUp(0, 1000, (value) => values.push(value));
    vi.advanceTimersByTime(COUNT_MS / 4);
    stop();
    const stopped = values.length;
    vi.advanceTimersByTime(COUNT_MS);

    expect(values).toHaveLength(stopped);
    expect(values.at(-1)).toBeLessThan(1000);
  });

  it('works where the browser does not draw frames', () => {
    vi.useFakeTimers();
    vi.stubGlobal('requestAnimationFrame', undefined);
    vi.stubGlobal('cancelAnimationFrame', undefined);
    const values: number[] = [];

    const stop = countUp(0, 10, (value) => values.push(value));
    vi.advanceTimersByTime(COUNT_MS + 100);
    stop();

    expect(values.at(-1)).toBe(10);
    vi.unstubAllGlobals();
  });
});
