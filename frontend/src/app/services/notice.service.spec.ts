import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { authInterceptor } from '../interceptors/auth.interceptor';
import { ASH_SESSION, storeSession } from '../testing/session';
import {
  NOTICE_FETCH,
  NOTICE_STREAM_URL,
  NOTICES_READ_URL,
  NOTICES_URL,
  NoticeService,
  RETRY_FIRST_MS,
  RETRY_MAX_MS,
  SseParser,
} from './notice.service';
import { SessionStorageService } from './session-storage.service';
import { tabName } from './tab-name';

/** A stream the test writes into, as the API would */
function openStream() {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({ start: (c) => void (controller = c) });
  const encoder = new TextEncoder();
  return {
    response: { status: 200, ok: true, body } as Response,
    write: (text: string) => controller.enqueue(encoder.encode(text)),
    end: () => controller.close(),
  };
}

const answer = (status: number) => ({ status, ok: status < 300, body: null }) as Response;

describe('SseParser', () => {
  it('reads the messages, whatever the pieces they arrive in', () => {
    const parser = new SseParser();
    expect(parser.push('event: notice\nda')).toEqual([]);
    expect(parser.push('ta: {}\n\n')).toEqual([{ event: 'notice', data: '{}' }]);
    expect(parser.push('data:one\r\ndata: two\r\n\r\n')).toEqual([
      { event: 'message', data: 'one\ntwo' },
    ]);
  });

  it('skips comments, empty messages and unknown fields', () => {
    const parser = new SseParser();
    expect(parser.push(': ping\n\nevent: notice\n\nid: 3\nretry\ndata\n\n')).toEqual([
      { event: 'message', data: '' },
    ]);
  });
});

describe('NoticeService', () => {
  let visibility: DocumentVisibilityState;

  beforeEach(() => {
    visibility = 'visible';
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });

  afterEach(() => {
    TestBed.inject(NoticeService).stop();
    vi.useRealTimers();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  function setup(fetch = vi.fn<typeof globalThis.fetch>()) {
    storeSession();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: NOTICE_FETCH, useValue: fetch },
      ],
    });
    const events = {
      opened: vi.fn(),
      notice: vi.fn(),
      prices: vi.fn(),
      friends: vi.fn(),
      live: vi.fn(),
      rejected: vi.fn(),
    };
    return {
      service: TestBed.inject(NoticeService),
      http: TestBed.inject(HttpTestingController),
      fetch,
      events,
    };
  }

  /** Lets the promises of the stream go on, and the clock if asked */
  const wait = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

  const setVisibility = (state: DocumentVisibilityState) => {
    visibility = state;
    document.dispatchEvent(new Event('visibilitychange'));
  };

  it('lists the unread notices and marks them as read', async () => {
    const { service, http } = setup();
    const listed = firstValueFrom(service.list());
    http.expectOne(NOTICES_URL).flush({ notices: [] });
    expect(await listed).toEqual({ notices: [] });

    const read = firstValueFrom(service.markRead([1, 2]));
    const request = http.expectOne(NOTICES_READ_URL);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ ids: [1, 2] });
    request.flush(null, { status: 204, statusText: 'No Content' });
    await read;
  });

  it('opens the stream with the token and tells each notice, but not the pings', async () => {
    const stream = openStream();
    const { service, fetch, events } = setup(vi.fn().mockResolvedValue(stream.response));
    service.listen('ash-token', events);
    await wait();

    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe(NOTICE_STREAM_URL);
    expect(init!.headers).toEqual({
      Authorization: 'Bearer ash-token',
      Accept: 'text/event-stream',
      'X-Tab': tabName(),
    });
    expect(events.opened).toHaveBeenCalledTimes(1);

    stream.write(': ping\n\n');
    await wait();
    expect(events.notice).not.toHaveBeenCalled();
    stream.write('event: notice\ndata: {}\n\n');
    await wait();
    expect(events.notice).toHaveBeenCalledTimes(1);

    stream.write('event: prices\ndata: {}\n\n');
    await wait();
    expect(events.prices).toHaveBeenCalledTimes(1);

    stream.write('event: friends\ndata: {}\n\n');
    await wait();
    expect(events.friends).toHaveBeenCalledTimes(1);

    stream.write('event: live\ndata: {}\n\n');
    await wait();
    expect(events.live).toHaveBeenCalledTimes(1);
    expect(events.notice).toHaveBeenCalledTimes(1);
  });

  it('stops on a rejected session without logging out by itself', async () => {
    const { service, fetch, events } = setup(vi.fn().mockResolvedValue(answer(401)));
    service.listen('ash-token', events);
    await wait(RETRY_MAX_MS * 2);

    expect(events.rejected).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(SessionStorageService).token()).toBe(ASH_SESSION.token);
  });

  it('reconnects waiting longer each time, up to a cap, and from the start once open', async () => {
    const stream = openStream();
    const fetch = vi.fn<typeof globalThis.fetch>().mockRejectedValue(new TypeError('offline'));
    const { service, events } = setup(fetch);
    service.listen('ash-token', events);
    await wait();
    expect(fetch).toHaveBeenCalledTimes(1);

    let delay = RETRY_FIRST_MS;
    for (let attempt = 2; attempt <= 8; attempt++) {
      await wait(delay - 1);
      expect(fetch).toHaveBeenCalledTimes(attempt - 1);
      await wait(1);
      expect(fetch).toHaveBeenCalledTimes(attempt);
      delay = Math.min(delay * 2, RETRY_MAX_MS);
    }
    expect(delay).toBe(RETRY_MAX_MS);

    // A server error waits too; an open stream that closes starts again from the shortest wait
    fetch.mockResolvedValueOnce(answer(502)).mockResolvedValueOnce(stream.response);
    await wait(RETRY_MAX_MS);
    expect(fetch).toHaveBeenCalledTimes(9);
    await wait(RETRY_MAX_MS);
    expect(fetch).toHaveBeenCalledTimes(10);
    expect(events.opened).toHaveBeenCalledTimes(1);
    stream.end();
    await wait(RETRY_FIRST_MS);
    expect(fetch).toHaveBeenCalledTimes(11);
  });

  it('closes while the page is hidden and opens again as soon as it is visible', async () => {
    const first = openStream();
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(first.response)
      .mockRejectedValueOnce(new TypeError('offline'))
      .mockResolvedValue(openStream().response);
    const { service, events } = setup(fetch);
    service.listen('ash-token', events);
    await wait();
    const signal = fetch.mock.calls[0][1]!.signal!;

    setVisibility('hidden');
    await wait(RETRY_MAX_MS);
    expect(signal.aborted).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);

    setVisibility('visible');
    await wait();
    expect(fetch).toHaveBeenCalledTimes(2);

    // A failure while hidden waits for the page to show up again
    setVisibility('hidden');
    await wait(RETRY_MAX_MS);
    expect(fetch).toHaveBeenCalledTimes(2);
    setVisibility('visible');
    await wait();
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(events.opened).toHaveBeenCalledTimes(2);
  });

  it('does not open while the page is hidden, and stops for good when told', async () => {
    visibility = 'hidden';
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(openStream().response);
    const { service, events } = setup(fetch);
    service.listen('ash-token', events);
    await wait();
    expect(fetch).not.toHaveBeenCalled();

    setVisibility('visible');
    await wait();
    expect(fetch).toHaveBeenCalledTimes(1);
    const signal = fetch.mock.calls[0][1]!.signal!;

    service.stop();
    expect(signal.aborted).toBe(true);
    setVisibility('hidden');
    setVisibility('visible');
    await wait(RETRY_MAX_MS);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
