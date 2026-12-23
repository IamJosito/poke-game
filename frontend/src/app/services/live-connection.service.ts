import { DOCUMENT } from '@angular/common';
import { inject, Injectable, InjectionToken, isDevMode } from '@angular/core';
import { LiveCommand, LiveEvent } from '../models/live-trade.model';
import { SessionStorageService } from './session-storage.service';

/**
 * Address of the live connection. The published app goes straight to the API: Vercel cuts what it
 * forwards after 120 seconds. In development it goes through the proxy, like everything else.
 */
export const LIVE_URL = new InjectionToken<string>('LIVE_URL', {
  factory: () => {
    if (!isDevMode()) {
      return 'wss://pokegame-api.onrender.com/api/friends/live';
    }
    const { protocol, host } = inject(DOCUMENT).location;
    return `${protocol === 'https:' ? 'wss' : 'ws'}://${host}/api/friends/live`;
  },
});

/** Opens a `WebSocket` of the browser, replaced in the tests */
export const LIVE_SOCKET = new InjectionToken<(url: string) => WebSocket>('LIVE_SOCKET', {
  factory: () => (url) => new WebSocket(url),
});

/** How long the server keeps the place of who loses the connection */
export const BACK_MS = 10_000;
/** Between two attempts to come back */
export const LIVE_RETRY_MS = 1000;
/** The server says something every 5 seconds: after this long in silence the connection is dead */
export const SILENCE_MS = 12_000;

const NORMAL = 1000;
/** Not allowed in, so trying again would not help */
const REFUSED = 1008;

/** The name of this tab, kept when it is reloaded, to take its place back in a room */
export const LIVE_TAB_KEY = 'pokegame.live-tab';

/** What happens in a room */
export type LiveListener = {
  event(event: LiveEvent): void;
  /** The connection was cut, and it is trying to come back; or it did */
  connected(connected: boolean): void;
  /** There is no way back: too late, or the server closed the connection */
  lost(): void;
};

/** A place in a room. After `close` nothing else is told */
export type LiveConnection = { send(command: LiveCommand): void; close(): void };

/**
 * The live connection with the server, open only while in a room: a trade now, and whatever two
 * friends do at the same time. The session goes in the first message, never in the address.
 */
@Injectable({ providedIn: 'root' })
export class LiveConnectionService {
  private readonly url = inject(LIVE_URL);
  private readonly open = inject(LIVE_SOCKET);
  private readonly session = inject(SessionStorageService);

  enter(room: string, listener: LiveListener): LiveConnection {
    let socket: WebSocket | null = null;
    let over = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let silence: ReturnType<typeof setTimeout> | undefined;
    /** Until when it is worth trying to come back */
    let deadline = Date.now() + BACK_MS;

    const finish = () => {
      over = true;
      clearTimeout(retry);
      clearTimeout(silence);
      socket?.close(NORMAL);
      socket = null;
    };
    const giveUp = () => {
      finish();
      listener.lost();
    };
    const cut = () => {
      clearTimeout(silence);
      const dead = socket;
      socket = null;
      dead?.close();
      if (Date.now() >= deadline) {
        giveUp();
        return;
      }
      listener.connected(false);
      retry = setTimeout(connect, LIVE_RETRY_MS);
    };
    const heard = () => {
      clearTimeout(silence);
      deadline = Date.now() + SILENCE_MS + BACK_MS;
      silence = setTimeout(() => {
        deadline = Date.now() + BACK_MS;
        cut();
      }, SILENCE_MS);
    };
    const connect = () => {
      const token = this.session.token();
      if (over || !token) {
        return;
      }
      const current = this.open(this.url);
      socket = current;
      const isCurrent = () => !over && socket === current;
      // One that does not even open is tried again
      silence = setTimeout(() => isCurrent() && cut(), SILENCE_MS / 4);
      current.addEventListener('open', () => {
        if (isCurrent()) {
          current.send(JSON.stringify({ type: 'auth', token }));
          current.send(JSON.stringify({ type: 'join', room, client: this.tab() }));
        }
      });
      current.addEventListener('message', ({ data }) => {
        if (!isCurrent()) {
          return;
        }
        heard();
        const event = JSON.parse(data) as LiveEvent;
        if (event.type !== 'ping') {
          listener.connected(true);
          listener.event(event);
        }
      });
      current.addEventListener('close', ({ code }) => {
        if (!isCurrent()) {
          return;
        }
        // The server does not close it like this by accident: another tab took the place, the
        // session ended or it never was a place for this user
        if (code === NORMAL || code === REFUSED) {
          giveUp();
          return;
        }
        deadline = Math.min(deadline, Date.now() + BACK_MS);
        cut();
      });
    };
    connect();

    return {
      send: (command) => {
        if (socket?.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify(command));
        }
      },
      close: finish,
    };
  }

  private tab(): string {
    let tab = sessionStorage.getItem(LIVE_TAB_KEY);
    if (!tab) {
      // `randomUUID` is missing without https, as in a phone that tests the app of the computer
      tab = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
      sessionStorage.setItem(LIVE_TAB_KEY, tab);
    }
    return tab;
  }
}
