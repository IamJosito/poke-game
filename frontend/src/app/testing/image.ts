import { Provider } from '@angular/core';
import { CREATE_IMAGE } from '../services/image-preloader.service';

/**
 * The test DOM never downloads images: these ones finish when the test says so, or on
 * their own with `automatic`: at once with `cached`, as those the browser already has.
 */
export class FakeImage {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  private url = '';

  constructor(
    private readonly automatic: boolean,
    private readonly cached = false,
  ) {}

  get src(): string {
    return this.url;
  }

  set src(url: string) {
    this.url = url;
    if (this.cached) {
      this.load();
    } else if (this.automatic) {
      queueMicrotask(() => this.load());
    }
  }

  load(): void {
    this.onload?.();
  }

  fail(): void {
    this.onerror?.();
  }
}

export function fakeImages({ automatic = false, cached = false } = {}) {
  const images: FakeImage[] = [];
  const create = () => {
    const image = new FakeImage(automatic, cached);
    images.push(image);
    return image as unknown as HTMLImageElement;
  };
  const provider: Provider = { provide: CREATE_IMAGE, useValue: create };
  const urls = () => images.map((image) => image.src);
  return { images, urls, provider };
}
