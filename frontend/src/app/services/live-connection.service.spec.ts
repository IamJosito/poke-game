import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { storeSession } from '../testing/session';
import {
  BACK_MS,
  LIVE_RETRY_MS,
  LIVE_SOCKET,
  LIVE_URL,
  LiveConnectionService,
  SILENCE_MS,
} from './live-connection.service';
import { TAB_NAME_KEY } from './tab-name';

class FakeSocket extends EventTarget {
  readyState: number = WebSocket.CONNECTING;
  readonly sent: Record<string, unknown>[] = [];
  readonly close = vi.fn();
  send(text: string): void {
    this.sent.push(JSON.parse(text));
  }
  open(): void {
    this.readyState = WebSocket.OPEN;
    this.dispatchEvent(new Event('open'));
  }
  tell(event: object): void {
    this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(event) }));
  }
  end(code: number): void {
    this.readyState = WebSocket.CLOSED;
    this.dispatchEvent(Object.assign(new Event('close'), { code }));
  }
}

describe('LiveConnectionService', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
    sessionStorage.clear();
  });

  function setup() {
    storeSession();
    const sockets: FakeSocket[] = [];
    const urls: string[] = [];
    TestBed.configureTestingModule({
      providers: [
        {
          provide: LIVE_SOCKET,
          useValue: (url: string) => {
            urls.push(url);
            sockets.push(new FakeSocket());
            return sockets.at(-1);
          },
        },
      ],
    });
    const listener = { event: vi.fn(), connected: vi.fn(), lost: vi.fn() };
    const connection = TestBed.inject(LiveConnectionService).enter('room', listener);
    return { sockets, urls, listener, connection };
  }

  it('says who it is in the first message, and never in the address', () => {
    const { sockets, urls, listener, connection } = setup();
    expect(urls).toEqual([`ws://${location.host}/api/friends/live`]);
    connection.send({ type: 'cancel' });
    sockets[0].open();

    const tab = sessionStorage.getItem(TAB_NAME_KEY);
    expect(tab).toBeTruthy();
    expect(sockets[0].sent).toEqual([
      { type: 'auth', token: 'ash-token' },
      { type: 'join', room: 'room', client: tab },
    ]);

    sockets[0].tell({ type: 'ping' });
    expect(listener.event).not.toHaveBeenCalled();
    sockets[0].tell({ type: 'cancelled' });
    expect(listener.connected).toHaveBeenCalledWith(true);
    expect(listener.event).toHaveBeenCalledWith({ type: 'cancelled' });
    connection.send({ type: 'confirm', revision: 3 });
    expect(sockets[0].sent.at(-1)).toEqual({ type: 'confirm', revision: 3 });
  });

  it('uses a safe connection with a safe page', () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: DOCUMENT, useValue: { location: { protocol: 'https:', host: 'example.com' } } },
      ],
    });
    expect(TestBed.inject(LIVE_URL)).toBe('wss://example.com/api/friends/live');
  });

  it('comes back after a cut, as the same tab', () => {
    const { sockets, listener } = setup();
    sockets[0].open();
    sockets[0].tell({ type: 'ping' });
    sockets[0].end(1006);
    expect(listener.connected).toHaveBeenLastCalledWith(false);

    vi.advanceTimersByTime(LIVE_RETRY_MS);
    sockets[1].open();
    expect(sockets[1].sent).toEqual(sockets[0].sent);
    sockets[1].tell({ type: 'cancelled' });
    expect(listener.connected).toHaveBeenLastCalledWith(true);
    // The old one has nothing else to say
    sockets[0].tell({ type: 'cancelled' });
    expect(listener.event).toHaveBeenCalledTimes(1);
    expect(listener.lost).not.toHaveBeenCalled();
  });

  it('gives up once the server does not keep the place any more', () => {
    const { sockets, listener } = setup();
    sockets[0].open();
    sockets[0].tell({ type: 'ping' });
    sockets[0].end(1006);
    for (let time = 0; time < BACK_MS + LIVE_RETRY_MS; time += LIVE_RETRY_MS) {
      vi.advanceTimersByTime(LIVE_RETRY_MS);
      sockets.at(-1)!.end(1006);
    }
    expect(listener.lost).toHaveBeenCalledTimes(1);
    const tried = sockets.length;
    vi.advanceTimersByTime(60_000);
    expect(sockets).toHaveLength(tried);
  });

  it('notices a connection that is dead without having been closed', () => {
    const { sockets, listener } = setup();
    sockets[0].open();
    sockets[0].tell({ type: 'ping' });
    vi.advanceTimersByTime(SILENCE_MS - 1);
    expect(listener.connected).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(listener.connected).toHaveBeenCalledWith(false);
    expect(sockets[0].close).toHaveBeenCalled();
    vi.advanceTimersByTime(LIVE_RETRY_MS);
    expect(sockets).toHaveLength(2);
  });

  it.each([1000, 1008])('does not insist when the server closes it with %i', (code) => {
    const { sockets, listener } = setup();
    sockets[0].open();
    sockets[0].end(code);
    vi.advanceTimersByTime(60_000);
    expect(listener.lost).toHaveBeenCalledTimes(1);
    expect(sockets).toHaveLength(1);
  });

  it('closes it saying that it is on purpose, and tells nothing else', () => {
    const { sockets, listener, connection } = setup();
    sockets[0].open();
    connection.close();
    expect(sockets[0].close).toHaveBeenCalledWith(1000);
    sockets[0].tell({ type: 'cancelled' });
    sockets[0].end(1006);
    vi.advanceTimersByTime(60_000);
    expect(listener.event).not.toHaveBeenCalled();
    expect(listener.lost).not.toHaveBeenCalled();
    expect(sockets).toHaveLength(1);
  });
});
