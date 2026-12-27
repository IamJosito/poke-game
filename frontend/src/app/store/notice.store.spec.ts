import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { STARTER_URL } from '../services/starter.service';
import { provideRouter } from '@angular/router';
import { authInterceptor } from '../interceptors/auth.interceptor';
import { GameActivity } from '../Minigames/game-activity';
import { Notice } from '../models/notice.model';
import { AUTH_URL } from '../services/auth.service';
import { FRIEND_ACTIVITY_URL, FRIENDS_URL } from '../services/friend.service';
import {
  NOTICE_FETCH,
  NOTICES_READ_URL,
  NOTICES_URL,
  NoticeService,
  NoticeStreamEvents,
} from '../services/notice.service';
import { PRICES_URL } from '../services/price.service';
import { SessionStorageService } from '../services/session-storage.service';
import { BROCK, DAWN, flushFriends } from '../testing/friends';
import { ASH_SESSION, storeSession } from '../testing/session';
import { AuthStore } from './auth.store';
import { CaptureStore } from './capture.store';
import { FriendStore } from './friend.store';
import { HeldItemStore } from './held-item.store';
import { InventoryStore } from './inventory.store';
import { nextView, NoticeStore } from './notice.store';
import { PriceStore } from './price.store';
import { WalletStore } from './wallet.store';

const at = '2026-12-01T10:00:00Z';

/** Lets every answer already sent reach the store */
const settle = () => new Promise((resolve) => setTimeout(resolve));
const BALLS: Notice = { id: 1, createdAt: at, kind: 'GIFT', itemId: 'great-ball', quantity: 3 };
const MONEY: Notice = {
  id: 2,
  createdAt: at,
  kind: 'GIFT',
  currency: 'pokedollars',
  quantity: 500,
};
const RESET: Notice = { id: 3, createdAt: at, kind: 'RESET' };
const PIKACHU: Notice = { id: 4, createdAt: at, kind: 'GIFT', pokemonId: 25, shiny: true };

const TRADED: Notice = {
  id: 5,
  createdAt: at,
  kind: 'TRADE_ACCEPTED',
  friendId: 2,
  username: 'Brock',
  pokemonId: 93,
  evolvedTo: 94,
};

describe('nextView', () => {
  it('shows a reset first, with the gifts it took away, and else every gift together', () => {
    expect(nextView([])).toBeNull();
    expect(nextView([BALLS, MONEY])).toEqual({ kind: 'GIFT', notices: [BALLS, MONEY] });
    expect(nextView([BALLS, RESET, PIKACHU])).toEqual({ kind: 'RESET', notices: [BALLS, RESET] });
  });
});

describe('NoticeStore', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  function setup({ session = true, platform = 'browser' } = {}) {
    storeSession(session ? undefined : null);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: PLATFORM_ID, useValue: platform },
        { provide: NOTICE_FETCH, useValue: () => new Promise(() => undefined) },
      ],
    });
    const service = TestBed.inject(NoticeService);
    const streams: { token: string; events: NoticeStreamEvents }[] = [];
    const listen = vi
      .spyOn(service, 'listen')
      .mockImplementation((token, events) => void streams.push({ token, events }));
    const stop = vi.spyOn(service, 'stop');
    const reloads = {
      wallet: vi.spyOn(TestBed.inject(WalletStore), 'load'),
      inventory: vi.spyOn(TestBed.inject(InventoryStore), 'load'),
      heldItems: vi.spyOn(TestBed.inject(HeldItemStore), 'load'),
      auth: vi.spyOn(TestBed.inject(AuthStore), 'refresh'),
      captures: vi.spyOn(TestBed.inject(CaptureStore), 'reload'),
    };
    const store = TestBed.inject(NoticeStore);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    // The check of the session of the auth store, on start
    http.match(`${AUTH_URL}/me`);
    /** Answers the request for the notices and lets the store keep them */
    const answer = async (notices: Notice[]) => {
      http.expectOne(NOTICES_URL).flush({ notices });
      await settle();
      TestBed.tick();
    };
    return {
      ...{ store, http, streams, listen, stop, reloads, answer },
      session: TestBed.inject(SessionStorageService),
      activity: TestBed.inject(GameActivity),
    };
  }

  it('listens to the stream of the session and shows every gift in one modal', async () => {
    const { store, streams, answer, http, reloads } = setup();
    expect(streams.map(({ token }) => token)).toEqual([ASH_SESSION.token]);
    await answer([BALLS, MONEY]);
    expect(store.showing()).toMatchSnapshot();

    // A new one while the modal is open waits for the next one
    streams[0].events.notice();
    await answer([BALLS, MONEY, PIKACHU]);
    expect(store.showing()!.notices).toEqual([BALLS, MONEY]);

    const closed = store.close();
    TestBed.tick();
    expect(store.showing()!.notices).toEqual([PIKACHU]);
    const read = http.expectOne(NOTICES_READ_URL);
    expect(read.request.body).toEqual({ ids: [1, 2] });
    // An answer sent before the API heard it does not bring them back
    streams[0].events.opened();
    read.flush(null, { status: 204, statusText: 'No Content' });
    await closed;
    await answer([BALLS, MONEY, PIKACHU]);
    expect(store.notices()).toEqual([PIKACHU]);

    expect(reloads.wallet).toHaveBeenCalledTimes(1);
    expect(reloads.inventory).toHaveBeenCalledTimes(1);
    expect(reloads.heldItems).toHaveBeenCalledTimes(1);
    expect(reloads.auth).toHaveBeenCalledTimes(1);
    expect(reloads.captures).toHaveBeenCalledTimes(1);
  });

  it('asks for the prices on start, on each connection and when they change', async () => {
    const { streams, http } = setup();
    const answer = (price: number) =>
      http
        .match(PRICES_URL)
        .map((request) => request.flush({ prices: [{ kind: 'ball', id: 'poke-ball', price }] }))
        .length;
    expect(answer(1)).toBe(1);

    streams[0].events.opened();
    expect(answer(2)).toBe(1);
    streams[0].events.prices();
    expect(answer(3)).toBe(1);
    await settle();

    expect(TestBed.inject(PriceStore).priceOf('ball', 'poke-ball')).toBe(3);
  });

  it('asks for the friends on each connection and when something about them changes', async () => {
    const { streams, http } = setup();
    http.expectNone(FRIENDS_URL);

    streams[0].events.opened();
    await flushFriends(http, [BROCK]);
    streams[0].events.friends();
    await flushFriends(http, [BROCK, DAWN]);

    expect(TestBed.inject(FriendStore).friends()).toEqual([BROCK, DAWN]);
  });

  it('tells what the player is doing on each connection and when it changes', async () => {
    const { http, streams } = setup();
    const activity = TestBed.inject(GameActivity);
    TestBed.tick();
    http.expectNone(FRIEND_ACTIVITY_URL);

    streams[0].events.opened();
    const first = http.expectOne(FRIEND_ACTIVITY_URL);
    expect(first.request.method).toBe('PUT');
    expect(first.request.body).toEqual({ activity: null });
    first.flush(null);
    await settle();

    activity.arcade.set('memory');
    TestBed.tick();
    http.expectOne(FRIEND_ACTIVITY_URL).flush(null);
    await settle();
    // The next round of the same minigame
    activity.arcade.set('memory');
    TestBed.tick();
    http.expectNone(FRIEND_ACTIVITY_URL);

    TestBed.inject(SessionStorageService).clear();
    activity.arcade.set(null);
    TestBed.tick();
    http.expectNone(FRIEND_ACTIVITY_URL);
  });

  it('shows a reset before anything else, and the gifts sent after it once closed', async () => {
    const { store, answer, http } = setup();
    await answer([BALLS, RESET, PIKACHU]);
    expect(store.showing()).toEqual({ kind: 'RESET', notices: [BALLS, RESET] });

    // Even if the API cannot be told, the modal goes and what changed is asked for again
    const closed = store.close();
    http.expectOne(NOTICES_READ_URL).flush('boom', { status: 500, statusText: 'Error' });
    await closed;
    TestBed.tick();
    expect(store.showing()).toEqual({ kind: 'GIFT', notices: [PIKACHU] });
    // The reset took the starter away too, unlike a gift
    http.expectOne(STARTER_URL).flush({ chosen: true, options: [] });
    const closedGift = store.close();
    http.expectOne(NOTICES_READ_URL).flush(null);
    await closedGift;
    http.expectNone(STARTER_URL);
  });

  it('tells the answers of friends apart, once each, and brings the Box up to date', async () => {
    const { store, streams, http, answer, activity, reloads } = setup();
    activity.set(true);
    await answer([TRADED]);
    expect(store.answers()).toEqual([]);
    expect(reloads.captures).toHaveBeenCalledTimes(1);
    activity.set(false);
    expect(store.answers()).toEqual([TRADED]);
    expect(store.showing()).toBeNull();

    void store.closeAnswer(TRADED.id);
    const read = http.expectOne(NOTICES_READ_URL);
    expect(read.request.body).toEqual({ ids: [TRADED.id] });
    read.flush('boom', { status: 500, statusText: 'Error' });
    streams[0].events.notice();
    await answer([TRADED]);
    expect(store.answers()).toEqual([]);
    expect(reloads.captures).toHaveBeenCalledTimes(1);
  });

  it('says nothing of the answers that a reset took away', async () => {
    const { store, answer } = setup();
    await answer([TRADED, RESET]);
    expect(store.answers()).toEqual([]);
    expect(store.showing()!.kind).toBe('RESET');
  });

  it('waits for the round of a minigame to end', async () => {
    const { store, answer, activity } = setup();
    activity.set(true);
    await answer([RESET]);
    expect(store.showing()).toBeNull();

    activity.set(false);
    TestBed.tick();
    expect(store.showing()!.kind).toBe('RESET');
  });

  it('closes the stream with the logout and opens another one with the next login', async () => {
    const { store, streams, stop, session, answer, http } = setup();
    await answer([BALLS]);

    session.clear();
    TestBed.tick();
    expect(stop).toHaveBeenCalled();
    expect(store.showing()).toBeNull();
    expect(store.notices()).toEqual([]);
    await store.close();
    http.expectNone(NOTICES_READ_URL);

    session.save({ token: 'misty-token', user: { id: 2, username: 'misty' } });
    TestBed.tick();
    expect(streams.map(({ token }) => token)).toEqual([ASH_SESSION.token, 'misty-token']);
    http.expectOne(NOTICES_URL).flush('boom', { status: 500, statusText: 'Error' });
    await settle();
    expect(store.notices()).toEqual([]);
  });

  it('only asks the usual check of the session when the stream is rejected', async () => {
    const { streams, session, http, answer } = setup();
    await answer([]);
    streams[0].events.rejected();
    http.expectOne(`${AUTH_URL}/me`).flush(ASH_SESSION.user);
    await settle();
    expect(session.token()).toBe(ASH_SESSION.token);
  });

  it('opens nothing without a session nor on the server', () => {
    const { listen, http } = setup({ session: false });
    expect(listen).not.toHaveBeenCalled();
    http.expectNone(NOTICES_URL);
    TestBed.resetTestingModule();
    localStorage.clear();

    const server = setup({ platform: 'server' });
    expect(server.listen).not.toHaveBeenCalled();
    server.http.expectNone(NOTICES_URL);
  });
});
