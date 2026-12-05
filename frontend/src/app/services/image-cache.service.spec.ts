import { TestBed } from '@angular/core/testing';
import { ImageCacheService, SERVICE_WORKER_URL, TAKEOVER_TIMEOUT_MS } from './image-cache.service';

describe('ImageCacheService', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function setup(serviceWorker?: object) {
    vi.stubGlobal('navigator', { serviceWorker });
    const done = vi.fn();
    const service = TestBed.inject(ImageCacheService);
    void service.ready().then(done);
    return { service, done };
  }

  function container({ controller = null as object | null, active = null as object | null } = {}) {
    const events = new EventTarget();
    return {
      controller,
      register: vi.fn().mockResolvedValue({ active }),
      addEventListener: events.addEventListener.bind(events),
      takeOver: () => events.dispatchEvent(new Event('controllerchange')),
    };
  }

  const flush = () => new Promise((resolve) => setTimeout(resolve));

  it('does nothing where service workers are not available', async () => {
    const { done } = setup();
    await flush();

    expect(done).toHaveBeenCalled();
  });

  it('waits for a new worker to take over, and installs it only once', async () => {
    const worker = container();
    const { service, done } = setup(worker);
    await flush();
    expect(done).not.toHaveBeenCalled();

    worker.takeOver();
    await service.ready();

    expect(worker.register).toHaveBeenCalledExactlyOnceWith(SERVICE_WORKER_URL);
  });

  it('does not wait for a worker that is already there', async () => {
    const { done } = setup(container({ active: {} }));
    await flush();

    expect(done).toHaveBeenCalled();
  });

  it('gives up on a worker that never takes over', async () => {
    vi.useFakeTimers();
    const { done } = setup(container());

    await vi.advanceTimersByTimeAsync(TAKEOVER_TIMEOUT_MS);

    expect(done).toHaveBeenCalled();
  });

  it('carries on when the registration fails', async () => {
    const worker = container();
    worker.register.mockRejectedValue(new Error('blocked'));
    const { done } = setup(worker);
    await flush();

    expect(done).toHaveBeenCalled();
  });
});
