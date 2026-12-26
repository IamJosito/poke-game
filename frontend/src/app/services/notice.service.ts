import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { inject, Injectable, InjectionToken } from '@angular/core';
import { Observable } from 'rxjs';
import { NoticeList } from '../models/notice.model';
import { TAB_HEADER, tabName } from './tab-name';

export const NOTICES_URL = '/api/notices';
export const NOTICES_READ_URL = `${NOTICES_URL}/read`;
export const NOTICE_STREAM_URL = `${NOTICES_URL}/stream`;

/** Wait before the first reconnection; it doubles with each failure up to the cap */
export const RETRY_FIRST_MS = 1000;
export const RETRY_MAX_MS = 30_000;

/** The `fetch` of the browser, replaced in the tests */
export const NOTICE_FETCH = new InjectionToken<typeof fetch>('NOTICE_FETCH', {
  factory: () => (input, init) => globalThis.fetch(input, init),
});

/** What the stream tells whoever listens to it */
export type NoticeStreamEvents = {
  /** The stream is open: anything sent while it was closed is waiting */
  opened(): void;
  /** Something new: the notices are asked for again */
  notice(): void;
  /** A purchase price changed */
  prices(): void;
  /** The friends, who of them is online or the requests changed */
  friends(): void;
  /** An invitation to a trade in person, or its room, changed */
  live(): void;
  /** The API rejected the session: the stream stops for good */
  rejected(): void;
};

/** One message of the stream */
export type SseMessage = { event: string; data: string };

/**
 * Reads the text of a Server-Sent Events stream piece by piece. A message ends with an empty line;
 * comments (`: ping`) and unknown fields are skipped.
 */
export class SseParser {
  private buffer = '';
  private event = '';
  private data: string[] = [];

  push(chunk: string): SseMessage[] {
    const lines = (this.buffer + chunk).split(/\r\n|\r|\n/);
    this.buffer = lines.pop() ?? '';
    const messages: SseMessage[] = [];
    for (const line of lines) {
      if (line === '') {
        if (this.data.length) {
          messages.push({ event: this.event || 'message', data: this.data.join('\n') });
        }
        this.event = '';
        this.data = [];
        continue;
      }
      if (line.startsWith(':')) {
        continue;
      }
      const colon = line.indexOf(':');
      const field = colon < 0 ? line : line.slice(0, colon);
      const value = colon < 0 ? '' : line.slice(colon + 1).replace(/^ /, '');
      if (field === 'event') {
        this.event = value;
      } else if (field === 'data') {
        this.data.push(value);
      }
    }
    return messages;
  }
}

/**
 * The notices of the account: what an admin gave it or whether it was reset. The stream only says
 * that something is new; the notices themselves come from `list`.
 *
 * The stream is opened with `fetch`, so it can send the session token (`EventSource` cannot), and
 * outside of `HttpClient`: a rejected stream does not log out by itself. It reconnects with a
 * growing wait, and only while the page is visible.
 */
@Injectable({ providedIn: 'root' })
export class NoticeService {
  private readonly http = inject(HttpClient);
  private readonly document = inject(DOCUMENT);
  private readonly fetch = inject(NOTICE_FETCH);

  private token: string | null = null;
  private events: NoticeStreamEvents | null = null;
  /** The connection open or opening; `null` while waiting or stopped */
  private connection: AbortController | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private delay = RETRY_FIRST_MS;
  private readonly visibilityChanged = () => this.onVisibility();

  list(): Observable<NoticeList> {
    return this.http.get<NoticeList>(NOTICES_URL);
  }

  markRead(ids: number[]): Observable<unknown> {
    return this.http.post(NOTICES_READ_URL, { ids });
  }

  /** Opens the stream of the session of [token], instead of any other one */
  listen(token: string, events: NoticeStreamEvents): void {
    this.stop();
    this.token = token;
    this.events = events;
    this.delay = RETRY_FIRST_MS;
    this.document.addEventListener('visibilitychange', this.visibilityChanged);
    void this.connect();
  }

  /** Closes the stream and stops reconnecting */
  stop(): void {
    this.document.removeEventListener('visibilitychange', this.visibilityChanged);
    this.token = null;
    this.events = null;
    this.disconnect();
  }

  private get hidden(): boolean {
    return this.document.visibilityState === 'hidden';
  }

  private disconnect(): void {
    const connection = this.connection;
    this.connection = null;
    connection?.abort();
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  /** A hidden page closes the stream; back on screen it opens again at once */
  private onVisibility(): void {
    if (this.hidden) {
      this.disconnect();
    } else if (!this.connection) {
      this.disconnect();
      this.delay = RETRY_FIRST_MS;
      void this.connect();
    }
  }

  private async connect(): Promise<void> {
    const events = this.events;
    if (!events || !this.token || this.hidden) {
      return;
    }
    const connection = new AbortController();
    this.connection = connection;
    const current = () => this.connection === connection;
    try {
      const response = await this.fetch(NOTICE_STREAM_URL, {
        headers: {
          Authorization: `Bearer ${this.token}`,
          Accept: 'text/event-stream',
          [TAB_HEADER]: tabName(),
        },
        cache: 'no-store',
        signal: connection.signal,
      });
      if (!current()) {
        return;
      }
      if (response.status === 401) {
        this.stop();
        events.rejected();
        return;
      }
      if (!response.ok || !response.body) {
        throw new Error(`Notice stream answered ${response.status}`);
      }
      this.delay = RETRY_FIRST_MS;
      events.opened();
      await this.read(response.body, events, connection.signal);
    } catch {
      // Closed, offline or refused: tried again below
    }
    if (current()) {
      this.connection = null;
      this.retry();
    }
  }

  private async read(
    body: ReadableStream<Uint8Array>,
    events: NoticeStreamEvents,
    signal: AbortSignal,
  ): Promise<void> {
    const reader = body.getReader();
    signal.addEventListener('abort', () => void reader.cancel().catch(() => undefined));
    const decoder = new TextDecoder();
    const parser = new SseParser();
    for (;;) {
      const { done, value } = await reader.read();
      if (done || signal.aborted) {
        return;
      }
      for (const { event } of parser.push(decoder.decode(value, { stream: true }))) {
        if (event === 'notice') {
          events.notice();
        } else if (event === 'prices') {
          events.prices();
        } else if (event === 'friends') {
          events.friends();
        } else if (event === 'live') {
          events.live();
        }
      }
    }
  }

  /** A hidden page waits to be visible again instead */
  private retry(): void {
    if (!this.events || this.hidden) {
      return;
    }
    const wait = this.delay;
    this.delay = Math.min(this.delay * 2, RETRY_MAX_MS);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.connect();
    }, wait);
  }
}
