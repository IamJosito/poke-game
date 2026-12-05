import { inject, Injectable, InjectionToken } from '@angular/core';

export const CREATE_IMAGE = new InjectionToken<() => HTMLImageElement>('CREATE_IMAGE', {
  providedIn: 'root',
  factory: () => () => new Image(),
});

/** An image that takes longer than this no longer holds the queue */
export const IMAGE_TIMEOUT_MS = 10_000;

export type PreloadOptions = {
  /** Requests in flight at the same time */
  concurrency: number;
  onProgress?: (done: number, total: number) => void;
  /** Checked before every request, to abandon a queue that is no longer needed */
  keepGoing?: () => boolean;
};

type Entry = { image: HTMLImageElement; settled: Promise<void> };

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

  private load(url: string): Promise<void> {
    const cached = this.cache.get(url);
    if (cached) {
      return cached.settled;
    }

    const image = this.createImage();
    const settled = new Promise<void>((resolve) => {
      const finish = (loaded: boolean) => {
        clearTimeout(timeout);
        if (!loaded) {
          this.cache.delete(url);
        }
        resolve();
      };
      const timeout = setTimeout(() => finish(false), IMAGE_TIMEOUT_MS);
      image.onload = () => finish(true);
      image.onerror = () => finish(false);
    });
    this.cache.set(url, { image, settled });
    image.src = url;
    return settled;
  }
}
