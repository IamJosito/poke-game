import { TestBed } from '@angular/core/testing';
import { fakeImages } from '../testing/image';
import { IMAGE_TIMEOUT_MS, ImagePreloaderService } from './image-preloader.service';

describe('ImagePreloaderService', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function setup() {
    const fake = fakeImages();
    TestBed.configureTestingModule({ providers: [fake.provider] });
    return { ...fake, service: TestBed.inject(ImagePreloaderService) };
  }

  const flush = () => new Promise((resolve) => setTimeout(resolve));

  it('requests only a few images at once and reports the progress', async () => {
    const { service, images, urls } = setup();
    const progress: string[] = [];
    const finished = service.preload(['a', 'b', 'c', 'a'], {
      concurrency: 2,
      onProgress: (done, total) => progress.push(`${done}/${total}`),
    });

    expect(urls()).toEqual(['a', 'b']);
    images[0].load();
    await flush();
    expect(urls()).toEqual(['a', 'b', 'c']);
    images[1].load();
    images[2].load();
    await finished;

    expect(progress).toMatchSnapshot();
  });

  it('keeps loaded images and requests the failed ones again', async () => {
    const { service, images, urls } = setup();
    const first = service.preload(['ok', 'broken'], { concurrency: 2 });
    images[0].load();
    images[1].fail();
    await first;

    void service.preload(['ok', 'broken'], { concurrency: 2 });
    await flush();

    expect(urls()).toEqual(['ok', 'broken', 'broken']);
  });

  it('gives up on an image that never answers', async () => {
    vi.useFakeTimers();
    const { service } = setup();
    const done = vi.fn();
    void service.preload(['slow'], { concurrency: 1 }).then(done);

    await vi.advanceTimersByTimeAsync(IMAGE_TIMEOUT_MS);

    expect(done).toHaveBeenCalled();
  });

  it('stops asking when the queue is abandoned', async () => {
    const { service, images, urls } = setup();
    let wanted = true;
    const finished = service.preload(['a', 'b'], { concurrency: 1, keepGoing: () => wanted });

    wanted = false;
    images[0].load();
    await finished;

    expect(urls()).toEqual(['a']);
  });

  it('creates real images by default', () => {
    vi.useFakeTimers();
    const created = vi.spyOn(globalThis, 'Image');

    void TestBed.inject(ImagePreloaderService).preload(['data:,'], { concurrency: 1 });

    expect(created).toHaveBeenCalled();
  });
});
