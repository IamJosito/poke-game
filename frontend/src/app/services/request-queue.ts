import { Injectable } from '@angular/core';

/**
 * Runs requests one after the other. A visitor's wallet is a signed token that each answer
 * replaces: two requests sent with the same token would each undo what the other did. With
 * nothing waiting, a request goes out at once.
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
