import { Injectable, signal } from '@angular/core';

/** Something that waits for its time, and how many milliseconds it has left when the clock stops */
type Wait = {
  run: () => void;
  /** Between one time and the next one, when it happens again and again */
  every: number | null;
  left: number;
  startedAt: number;
  timer: ReturnType<typeof setTimeout> | undefined;
};

/**
 * The time of the page, for whatever has to stay as it is while something else is over it: the
 * waits of a game stop when it does and go on with the time they had left. What goes over the page
 * provides a clock of its own, which keeps running.
 */
@Injectable({ providedIn: 'root' })
export class PageClock {
  private readonly stopped = signal(false);
  readonly paused = this.stopped.asReadonly();

  private readonly waits = new Set<Wait>();
  private pausedAt = 0;
  /** How long it has been stopped, all in all */
  private lost = 0;

  /** Milliseconds that only go by while the clock runs */
  now(): number {
    return (this.stopped() ? this.pausedAt : performance.now()) - this.lost;
  }

  /** `run` once `milliseconds` go by; the answer calls it off */
  after(milliseconds: number, run: () => void): () => void {
    return this.add(milliseconds, null, run);
  }

  /** `run` every `milliseconds`, until the answer is called */
  every(milliseconds: number, run: () => void): () => void {
    return this.add(milliseconds, milliseconds, run);
  }

  pause(): void {
    if (this.stopped()) {
      return;
    }
    this.pausedAt = performance.now();
    this.stopped.set(true);
    for (const wait of this.waits) {
      clearTimeout(wait.timer);
      wait.left = Math.max(0, wait.left - (this.now() - wait.startedAt));
    }
  }

  resume(): void {
    if (!this.stopped()) {
      return;
    }
    this.lost += performance.now() - this.pausedAt;
    this.stopped.set(false);
    this.waits.forEach((wait) => this.start(wait));
  }

  private add(milliseconds: number, every: number | null, run: () => void): () => void {
    const wait: Wait = { run, every, left: milliseconds, startedAt: 0, timer: undefined };
    this.waits.add(wait);
    if (!this.stopped()) {
      this.start(wait);
    }
    return () => {
      clearTimeout(wait.timer);
      this.waits.delete(wait);
    };
  }

  private start(wait: Wait): void {
    wait.startedAt = this.now();
    wait.timer = setTimeout(() => {
      if (wait.every === null) {
        this.waits.delete(wait);
      } else {
        wait.left = wait.every;
        this.start(wait);
      }
      wait.run();
    }, wait.left);
  }
}
