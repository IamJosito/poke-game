import { Injectable } from '@angular/core';

/**
 * Runs requests one after the other, so their answers come in the order of what was done and none
 * undoes a later one. With nothing waiting, a request goes out at once.
 */
@Injectable({ providedIn: 'root' })
export class RequestQueue {
  private running = 0;
  private last: Promise<unknown> = Promise.resolve();

  run<T>(task: () => Promise<T>): Promise<T> {
    const next = this.running ? this.last.then(() => task()) : task();
    this.running++;
    this.last = next.then(
      () => this.running--,
      () => this.running--,
    );
    return next;
  }
}
