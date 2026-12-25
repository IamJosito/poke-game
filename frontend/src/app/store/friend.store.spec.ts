import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  FRIEND_GROUPS_URL,
  FRIEND_INBOX_URL,
  FRIEND_REQUESTS_URL,
  FRIENDS_URL,
} from '../services/friend.service';
import { SessionStorageService } from '../services/session-storage.service';
import {
  BRENDAN,
  BRENDAN_REQUEST,
  BROCK,
  BROCK_TRADE,
  DAWN,
  DAWN_GIFT,
  FAVOURITES,
  flushFriends,
  inboxOf,
  RIVALS,
  SENT_GIFT,
  settleFriends,
} from '../testing/friends';
import { copyOf } from '../testing/captures';
import { CaptureStore } from './capture.store';
import { OAK_ADMIN_SESSION, storeSession } from '../testing/session';
import { SoundService } from '../sound/sound.service';
import { FriendStore, GROUP_LIMIT } from './friend.store';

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

  it('has the friends and counts what waits', async () => {
    const { store, http } = setup();
    void store.load();
    await flushFriends(http, [BROCK, DAWN], [BRENDAN_REQUEST]);

    expect(store.friends()).toEqual([BROCK, DAWN]);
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
      lists[index].flush({ friends: index ? [BROCK] : [], limit: 50, groups: [] });
      inboxes[index].flush(inboxOf());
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
        http.expectOne(FRIENDS_URL).flush({ friends: [], limit: 50, groups: [] });
        http.expectOne(FRIEND_INBOX_URL).flush({ ...inboxOf(), count });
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
    expect(store.answering()).toEqual({ kind: 'requests', id: 9 });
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
    expect(store.answerError()).toEqual({
      kind: 'requests',
      id: 9,
      key: 'friends.otherLimitReached',
    });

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

  it('keeps the trades, the gifts and what was sent, which does not count for the badge', async () => {
    const { store, http } = setup();
    const reload = vi.spyOn(TestBed.inject(CaptureStore), 'reload');
    void store.load();
    await flushFriends(http, [BROCK], [BRENDAN_REQUEST], {
      trades: [BROCK_TRADE],
      gifts: [DAWN_GIFT],
      sent: [SENT_GIFT],
    });

    expect(store.pending()).toBe(3);
    expect(store.trades()).toEqual([BROCK_TRADE]);
    expect(store.gifts()).toEqual([DAWN_GIFT]);
    expect(store.sent()).toEqual([SENT_GIFT]);
    // Nobody saw the Box before that
    expect(reload).not.toHaveBeenCalled();

    // Answered: the copy is not reserved any more
    void store.load();
    await flushFriends(http, [BROCK]);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('sends a trade and a gift, and tells why one could not be sent', async () => {
    const { store, http } = setup();
    const trade = store.sendTrade(2, 7, 25);
    const request = http.expectOne(`${FRIENDS_URL}/2/trades`);
    expect(request.request.body).toEqual({ copyId: 7, pokemonId: 25 });
    request.flush(SENT_GIFT);
    await settleFriends();
    await flushFriends(http, [BROCK], [], { sent: [SENT_GIFT] });
    expect(await trade).toBeNull();
    expect(store.sent()).toHaveLength(1);

    const gift = store.sendGift(2, 7);
    const refused = http.expectOne(`${FRIENDS_URL}/2/gifts`);
    expect(refused.request.body).toEqual({ copyId: 7 });
    refused.flush({ code: 'COPY_NOT_AVAILABLE' }, conflict);
    expect(await gift).toBe('friends.copyNotAvailable');
  });

  it('answers with the Pokémon received, or keeps why it could not be', async () => {
    const { store, http } = setup();
    const received = { copy: copyOf({ id: 7, pokemonId: 94 }), evolvedFrom: 93 };
    const trade = store.acceptTrade(21, 5);
    const request = http.expectOne(`${FRIENDS_URL}/trades/21/accept`);
    expect(request.request.body).toEqual({ copyId: 5 });
    request.flush(received);
    await settleFriends();
    await flushFriends(http);
    expect(await trade).toEqual(received);

    const gift = store.acceptGift(22);
    http.expectOne(`${FRIENDS_URL}/gifts/22/accept`).flush({ code: 'BOXES_FULL' }, conflict);
    await settleFriends();
    await flushFriends(http, [], [], { gifts: [DAWN_GIFT] });
    expect(await gift).toBeNull();
    expect(store.answerError()).toEqual({ kind: 'gifts', id: 22, key: 'friends.boxesFull' });
    store.clearAnswerError();
    expect(store.answerError()).toBeNull();
  });

  it('rejects what was received and cancels what was sent', async () => {
    const { store, http } = setup();
    const rejected = store.rejectOffer('trades', 21);
    http.expectOne(`${FRIENDS_URL}/trades/21/reject`).flush(null);
    await settleFriends();
    await flushFriends(http);
    await rejected;

    const cancelled = store.cancelOffer('gifts', 24);
    const request = http.expectOne(`${FRIENDS_URL}/gifts/24`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
    await settleFriends();
    await flushFriends(http);
    await cancelled;
    expect(store.answering()).toBeNull();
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

  it('makes, renames and deletes groups, and says why it cannot', async () => {
    const { store, http } = setup();
    const created = store.createGroup('Rivals');
    const request = http.expectOne(FRIEND_GROUPS_URL);
    expect(request.request.body).toEqual({ name: 'Rivals' });
    request.flush(RIVALS);
    await settleFriends();
    await flushFriends(http, [BROCK], [], {}, [RIVALS]);
    expect(await created).toBeNull();
    expect(store.groups()).toEqual([RIVALS]);

    const repeated = store.createGroup('rivals');
    http.expectOne(FRIEND_GROUPS_URL).flush({ code: 'GROUP_NAME_TAKEN' }, conflict);
    expect(await repeated).toBe('friends.groupTaken');
    const tooMany = store.createGroup('Another');
    http.expectOne(FRIEND_GROUPS_URL).flush({ code: 'GROUP_LIMIT' }, conflict);
    expect(await tooMany).toBe('friends.groupLimit');

    // Deleted in another browser: the list is asked for again
    const renamed = store.renameGroup(5, 'Friends');
    const patch = http.expectOne(`${FRIEND_GROUPS_URL}/5`);
    expect([patch.request.method, patch.request.body]).toEqual(['PATCH', { name: 'Friends' }]);
    patch.flush({ code: 'GROUP_NOT_FOUND' }, missing);
    await settleFriends();
    await flushFriends(http, [BROCK], [], {}, [FAVOURITES]);
    expect(await renamed).toBe('friends.failed');
    expect(store.groups()).toEqual([FAVOURITES]);

    const deleted = store.deleteGroup(6);
    http.expectOne({ method: 'DELETE', url: `${FRIEND_GROUPS_URL}/6` }).flush(null);
    await settleFriends();
    await flushFriends(http, [BROCK]);
    expect(await deleted).toBeNull();
    expect(store.groups()).toEqual([]);
  });

  it('has no room for more groups than the limit', async () => {
    const { store, http } = setup();
    const groups = Array.from({ length: GROUP_LIMIT }, (_, id) => ({ id, name: `Group ${id}` }));
    void store.load();
    await flushFriends(http, [], [], {}, groups.slice(1));
    expect(store.groupsFull()).toBe(false);
    void store.load();
    await flushFriends(http, [], [], {}, groups);
    expect(store.groupsFull()).toBe(true);
  });

  it('moves friends at once, one after the other, and asks for the list after the last', async () => {
    const { store, http } = setup();
    void store.load();
    await flushFriends(http, [BROCK, DAWN], [], {}, [RIVALS]);
    const groupsOf = () => store.friends().map(({ groupId }) => groupId ?? null);

    // This answer does not know about the move that comes after it
    void store.load();
    const old = http.expectOne(FRIENDS_URL);
    const oldInbox = http.expectOne(FRIEND_INBOX_URL);
    const first = store.moveTo(2, 5);
    const second = store.moveTo(3, 5);
    expect(groupsOf()).toEqual([5, 5]);
    old.flush({ friends: [BROCK, DAWN], limit: 50, groups: [RIVALS] });
    oldInbox.flush(inboxOf());
    await settleFriends();
    expect(groupsOf()).toEqual([5, 5]);

    const put = http.expectOne(`${FRIENDS_URL}/2/group`);
    expect([put.request.method, put.request.body]).toEqual(['PUT', { groupId: 5 }]);
    http.expectNone(`${FRIENDS_URL}/3/group`);
    // The stream says that something changed, but there is a move to go
    void store.load();
    put.flush(null);
    await settleFriends();
    http.expectNone(FRIENDS_URL);
    expect(await first).toBe(true);

    http.expectOne(`${FRIENDS_URL}/3/group`).flush('boom', { status: 500, statusText: 'Error' });
    await settleFriends();
    await flushFriends(http, [{ ...BROCK, groupId: 5 }, DAWN], [], {}, [RIVALS]);
    expect(await second).toBe(false);
    expect(groupsOf()).toEqual([5, null]);
  });
});
