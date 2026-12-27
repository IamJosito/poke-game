import { inject, Injectable, InjectionToken } from '@angular/core';
import { PageClock } from '../shared/Standby/page-clock';

export const CREATE_IMAGE = new InjectionToken<() => HTMLImageElement>('CREATE_IMAGE', {
  providedIn: 'root',
  factory: () => () => new Image(),
});

/** An image that takes longer than this no longer holds the queue */
export const IMAGE_TIMEOUT_MS = 10_000;
/** The most that whatever plays with an image waits for it: then it goes on without it */
export const ARRIVAL_MS = 3000;

export type PreloadOptions = {
  /** Requests in flight at the same time */
  concurrency: number;
  onProgress?: (done: number, total: number) => void;
  /** Checked before every request, to abandon a queue that is no longer needed */
  keepGoing?: () => boolean;
};

type Entry = { image: HTMLImageElement; settled: Promise<void>; loaded: boolean };

/**
 * Downloads images ahead of time, a few at once. Holding on to them keeps them in the
 * memory cache of the browser, so the pages show them without asking again. Browser only.
 */
@Injectable({ providedIn: 'root' })
export class ImagePreloaderService {
  private readonly createImage = inject(CREATE_IMAGE);
  private readonly cache = new Map<string, Entry>();

  /** Never rejects: an image that fails is simply requested again when it is shown */
  async preload(urls: string[], options: PreloadOptions): Promise<void> {
    const { concurrency, onProgress, keepGoing = () => true } = options;
    const queue = [...new Set(urls)];
    const total = queue.length;
    let done = 0;
    let next = 0;

    const worker = async () => {
      while (next < total && keepGoing()) {
        await this.load(queue[next++]);
        onProgress?.(++done, total);
      }
    };

    await Promise.all(Array.from({ length: Math.min(concurrency, total) }, worker));
  }

  /** Downloads what is about to be seen and waits for it, by that `clock`, but not forever */
  async arrival(urls: string[], clock: PageClock): Promise<void> {
    let inTime: () => void = () => undefined;
    const late = new Promise<void>((resolve) => (inTime = clock.after(ARRIVAL_MS, resolve)));
    await Promise.race([this.preload(urls, { concurrency: urls.length }), late]);
    inTime();
  }

  /** Whether an image is here already, so there is nothing to wait for */
  has(url: string): boolean {
    return this.cache.get(url)?.loaded ?? false;
  }

  private load(url: string): Promise<void> {
    const cached = this.cache.get(url);
    if (cached) {
      return cached.settled;
    }

    const image = this.createImage();
    const entry: Entry = { image, settled: Promise.resolve(), loaded: false };
    entry.settled = new Promise<void>((resolve) => {
      const finish = (loaded: boolean) => {
        clearTimeout(timeout);
        if (loaded) {
          entry.loaded = true;
        } else {
          this.cache.delete(url);
        }
        resolve();
      };
      const timeout = setTimeout(() => finish(false), IMAGE_TIMEOUT_MS);
      image.onload = () => finish(true);
      image.onerror = () => finish(false);
    });
    this.cache.set(url, entry);
    image.src = url;
    return entry.settled;
  }
}
