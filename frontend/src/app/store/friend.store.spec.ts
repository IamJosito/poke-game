import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FRIEND_INBOX_URL, FRIEND_REQUESTS_URL, FRIENDS_URL } from '../services/friend.service';
import { SessionStorageService } from '../services/session-storage.service';
import {
  BRENDAN,
  BRENDAN_REQUEST,
  BROCK,
  DAWN,
  flushFriends,
  settleFriends,
} from '../testing/friends';
import { OAK_ADMIN_SESSION, storeSession } from '../testing/session';
import { SoundService } from '../sound/sound.service';
import { FriendStore } from './friend.store';

describe('FriendStore', () => {
  afterEach(() => localStorage.clear());

  function setup({ session = true, platform = 'browser' } = {}) {
    storeSession(session ? undefined : null);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PLATFORM_ID, useValue: platform },
      ],
    });
    const store = TestBed.inject(FriendStore);
    TestBed.tick();
    return { store, http: TestBed.inject(HttpTestingController) };
  }

  const conflict = { status: 409, statusText: 'Conflict' };
  const missing = { status: 404, statusText: 'Not Found' };

  it('splits the friends by who is online and counts what waits', async () => {
    const { store, http } = setup();
    void store.load();
    await flushFriends(http, [BROCK, DAWN], [BRENDAN_REQUEST]);

    expect(store.online()).toEqual([BROCK]);
    expect(store.offline()).toEqual([DAWN]);
    expect(store.pending()).toBe(1);
    expect(store.full()).toBe(false);
    expect(store.status()).toBe('loaded');
  });

  it('keeps the latest answer when an older one comes after it', async () => {
    const { store, http } = setup();
    void store.load();
    void store.load();
    const lists = http.match(FRIENDS_URL);
    const inboxes = http.match(FRIEND_INBOX_URL);
    for (const index of [1, 0]) {
      lists[index].flush({ friends: index ? [BROCK] : [], limit: 50 });
      inboxes[index].flush({ count: 0, friendRequests: [] });
    }
    await settleFriends();

    expect(store.friends()).toEqual([BROCK]);
  });

  describe('the sound of something new', () => {
    function listening() {
      const { store, http } = setup();
      const play = vi.spyOn(TestBed.inject(SoundService), 'play');
      /** The server answers with [count] things waiting, of any kind */
      const receive = async (count: number) => {
        void store.load();
        http.expectOne(FRIENDS_URL).flush({ friends: [], limit: 50 });
        http.expectOne(FRIEND_INBOX_URL).flush({ count, friendRequests: [] });
        await settleFriends();
      };
      return { store, http, play, receive };
    }

    it('sounds once each time more is waiting, not when it is the same or less', async () => {
      const { play, receive } = listening();
      await receive(0);
      await receive(1);
      expect(play.mock.calls).toEqual([['friendNotice']]);

      await receive(1);
      await receive(0);
      expect(play).toHaveBeenCalledTimes(1);

      await receive(3);
      expect(play).toHaveBeenCalledTimes(2);
    });

    it('is quiet about what was already waiting, also after a first try that failed', async () => {
      const { store, http, play, receive } = listening();
      void store.load();
      http.expectOne(FRIEND_INBOX_URL);
      http.expectOne(FRIENDS_URL).flush('boom', { status: 500, statusText: 'Error' });
      await settleFriends();
      expect(store.status()).toBe('failed');

      await receive(2);
      expect(store.pending()).toBe(2);
      expect(play).not.toHaveBeenCalled();
    });

    it('is quiet about what was waiting for the next account', async () => {
      const { play, receive } = listening();
      await receive(0);
      TestBed.inject(SessionStorageService).save(OAK_ADMIN_SESSION);
      TestBed.tick();
      await receive(2);
      expect(play).not.toHaveBeenCalled();
    });
  });

  it('says it failed only while it knows nothing', async () => {
    const { store, http } = setup();
    const fail = async () => {
      void store.load();
      http.expectOne(FRIEND_INBOX_URL);
      http.expectOne(FRIENDS_URL).flush('boom', { status: 500, statusText: 'Error' });
      await settleFriends();
    };
    await fail();
    expect(store.status()).toBe('failed');

    void store.load();
    await flushFriends(http, [BROCK]);
    await fail();
    expect(store.status()).toBe('loaded');
    expect(store.friends()).toEqual([BROCK]);
  });

  it('asks someone, or finds out they are friends already', async () => {
    const { store, http } = setup();
    const asked = store.add('brock');
    const request = http.expectOne(FRIEND_REQUESTS_URL);
    expect(request.request.body).toEqual({ username: 'brock' });
    request.flush({ requested: 'Brock', friend: null });
    expect(await asked).toEqual({ kind: 'requested', username: 'Brock' });

    const befriended = store.add('dawn');
    http.expectOne(FRIEND_REQUESTS_URL).flush({ requested: null, friend: DAWN });
    await settleFriends();
    await flushFriends(http, [DAWN]);
    expect(await befriended).toEqual({ kind: 'friends', username: 'Dawn' });
    expect(store.friends()).toEqual([DAWN]);
  });

  it.each([
    [missing, {}, 'friends.noSuchUser'],
    [conflict, { code: 'ALREADY_FRIENDS' }, 'friends.alreadyFriends'],
    [conflict, { code: 'FRIEND_LIMIT' }, 'friends.limitReached'],
    [conflict, { code: 'OTHER_FRIEND_LIMIT' }, 'friends.otherLimitReached'],
    [{ status: 500, statusText: 'Error' }, null, 'friends.failed'],
  ])('tells why nobody was added: %o %o', async (status, body, key) => {
    const { store, http } = setup();
    const added = store.add('brock');
    http.expectOne(FRIEND_REQUESTS_URL).flush(body, status);
    expect(await added).toEqual({ kind: 'error', key });
  });

  it('accepts one request at a time and asks for everything again', async () => {
    const { store, http } = setup();
    const accepted = store.accept(9);
    void store.reject(9);
    expect(store.answering()).toBe(9);
    http.expectNone(`${FRIEND_REQUESTS_URL}/9/reject`);
    http.expectOne(`${FRIEND_REQUESTS_URL}/9/accept`).flush(BRENDAN);
    await settleFriends();
    await flushFriends(http, [BRENDAN]);
    await accepted;

    expect(store.friends()).toEqual([BRENDAN]);
    expect(store.answering()).toBeNull();
  });

  it('says why a request was not accepted, but not that it was answered elsewhere', async () => {
    const { store, http } = setup();
    void store.accept(9);
    http
      .expectOne(`${FRIEND_REQUESTS_URL}/9/accept`)
      .flush({ code: 'OTHER_FRIEND_LIMIT' }, conflict);
    await settleFriends();
    await flushFriends(http, [], [BRENDAN_REQUEST]);
    expect(store.answerError()).toEqual({ requestId: 9, key: 'friends.otherLimitReached' });

    void store.reject(9);
    http.expectOne(`${FRIEND_REQUESTS_URL}/9/reject`).flush(null, missing);
    await settleFriends();
    await flushFriends(http);
    expect(store.answerError()).toBeNull();
    expect(store.requests()).toEqual([]);
  });

  it('removes a friend, also one who had gone already, unless the server cannot be told', async () => {
    const { store, http } = setup();
    void store.load();
    await flushFriends(http, [BROCK, DAWN]);

    const failed = store.remove(2);
    const request = http.expectOne(`${FRIENDS_URL}/2`);
    expect(request.request.method).toBe('DELETE');
    request.flush('boom', { status: 500, statusText: 'Error' });
    expect(await failed).toBe(false);
    expect(store.friends()).toHaveLength(2);

    const removed = store.remove(2);
    http.expectOne(`${FRIENDS_URL}/2`).flush(null, missing);
    await settleFriends();
    expect(store.friends()).toEqual([DAWN]);
    await flushFriends(http, [DAWN]);
    expect(await removed).toBe(true);
  });

  it('forgets the friends with the session, and an answer on its way too', async () => {
    const { store, http } = setup();
    void store.load();
    await flushFriends(http, [BROCK], [BRENDAN_REQUEST]);
    void store.load();
    TestBed.inject(SessionStorageService).clear();
    TestBed.tick();
    await flushFriends(http, [BROCK]);

    expect(store.friends()).toEqual([]);
    expect(store.pending()).toBe(0);
    expect(store.status()).toBe('loading');
  });

  it('asks for nothing without a session nor on the server', () => {
    const guest = setup({ session: false });
    void guest.store.load();
    guest.http.expectNone(FRIENDS_URL);
    TestBed.resetTestingModule();

    const server = setup({ platform: 'server' });
    void server.store.load();
    server.http.expectNone(FRIENDS_URL);
  });
});
