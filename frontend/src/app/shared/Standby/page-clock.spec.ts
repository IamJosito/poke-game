import { PageClock } from './page-clock';

describe('PageClock', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('goes on with the time that was left, whatever it was stopped for', () => {
    const clock = new PageClock();
    const run = vi.fn();
    clock.after(1000, run);
    vi.advanceTimersByTime(400);
    const before = clock.now();

    clock.pause();
    clock.pause();
    expect(clock.paused()).toBe(true);
    vi.advanceTimersByTime(60_000);
    expect(run).not.toHaveBeenCalled();
    expect(clock.now()).toBe(before);

    clock.resume();
    clock.resume();
    expect(clock.now()).toBe(before);
    vi.advanceTimersByTime(599);
    expect(run).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(run).toHaveBeenCalledTimes(1);
    expect(clock.now()).toBe(before + 600);
  });

  it('can be stopped several times during the same wait', () => {
    const clock = new PageClock();
    const run = vi.fn();
    clock.after(900, run);
    for (let turn = 0; turn < 2; turn++) {
      vi.advanceTimersByTime(300);
      clock.pause();
      vi.advanceTimersByTime(5000);
      clock.resume();
    }
    vi.advanceTimersByTime(299);
    expect(run).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('holds what is asked for while it is stopped', () => {
    const clock = new PageClock();
    const run = vi.fn();
    clock.pause();
    clock.after(100, run);
    vi.advanceTimersByTime(1000);
    expect(run).not.toHaveBeenCalled();
    clock.resume();
    vi.advanceTimersByTime(100);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('repeats until it is called off, also from inside', () => {
    const clock = new PageClock();
    let times = 0;
    const stop = clock.every(50, () => {
      if (++times === 3) {
        stop();
      }
    });
    vi.advanceTimersByTime(70);
    clock.pause();
    vi.advanceTimersByTime(500);
    clock.resume();
    expect(times).toBe(1);
    vi.advanceTimersByTime(30);
    expect(times).toBe(2);
    vi.advanceTimersByTime(500);
    expect(times).toBe(3);
  });

  it('forgets what is called off, running or stopped', () => {
    const clock = new PageClock();
    const run = vi.fn();
    clock.after(100, run)();
    const cancel = clock.after(100, run);
    clock.pause();
    cancel();
    clock.resume();
    vi.advanceTimersByTime(1000);
    expect(run).not.toHaveBeenCalled();
  });
});
