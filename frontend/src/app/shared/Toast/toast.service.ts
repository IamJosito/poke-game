import { DestroyRef, inject, Injectable, signal } from '@angular/core';

/** How long a notice stays before it closes on its own */
export const TOAST_DURATION_MS = 5000;

export type Toast = {
  id: number;
  /** Green when it went well, red when it failed */
  ok: boolean;
  /** Already translated */
  message: string;
};

/** Notices at the top right of the screen, which close on their own or when pressed */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly items = signal<readonly Toast[]>([]);
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();
  private nextId = 1;

  readonly toasts = this.items.asReadonly();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.timers.forEach((timer) => clearTimeout(timer)));
  }

  success(message: string): void {
    this.show(true, message);
  }

  error(message: string): void {
    this.show(false, message);
  }

  dismiss(id: number): void {
    clearTimeout(this.timers.get(id));
    this.timers.delete(id);
    this.items.update((toasts) => toasts.filter((toast) => toast.id !== id));
  }

  private show(ok: boolean, message: string): void {
    const id = this.nextId++;
    this.items.update((toasts) => [...toasts, { id, ok, message }]);
    this.timers.set(
      id,
      setTimeout(() => this.dismiss(id), TOAST_DURATION_MS),
    );
  }
}
