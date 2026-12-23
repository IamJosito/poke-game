import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CAPTURES_URL, COPIES_URL } from '../services/capture.service';
import { FRIENDS_URL, LIVE_TRADES_URL } from '../services/friend.service';
import { SessionStorageService } from '../services/session-storage.service';
import { ToastService } from '../shared/Toast/toast.service';
import { SoundService } from '../sound/sound.service';
import { copyOf } from '../testing/captures';
import { BROCK, DAWN, settleFriends } from '../testing/friends';
import {
  fakeLiveConnection,
  HAUNTER_OFFER,
  invitationFrom,
  PIKACHU_OFFER,
  situationOf,
  tableOf,
} from '../testing/live-trade';
import { LiveTradeStore } from './live-trade.store';

describe('LiveTradeStore', () => {
  afterEach(() => localStorage.clear());

  function setup() {
    localStorage.setItem(
      'pokegame.session',
      JSON.stringify({ token: 'ash-token', user: { id: 1, username: 'ash' } }),
    );
    const live = fakeLiveConnection();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), live.provider],
    });
    const http = TestBed.inject(HttpTestingController);
    const store = TestBed.inject(LiveTradeStore);
    const play = vi.spyOn(TestBed.inject(SoundService), 'play');
    const load = async (parts: Parameters<typeof situationOf>[0] = {}) => {
      void store.load();
      http.expectOne(LIVE_TRADES_URL).flush(situationOf(parts));
      await settleFriends();
    };
    return { store, http, live, play, load };
  }

  it('invites a friend, or says why not', async () => {
    const { store, http } = setup();
    const invite = async (answer: [object | null, { status: number; statusText: string }]) => {
      const outcome = store.invite(2);
      http.expectOne(`${FRIENDS_URL}/2/live-trades`).flush(...answer);
      return outcome;
    };
    expect(await invite([{ id: 'x' }, { status: 201, statusText: 'Created' }])).toBeNull();
    const conflict = { status: 409, statusText: 'Conflict' };
    expect(await invite([{ code: 'FRIEND_OFFLINE' }, conflict])).toBe('friends.liveOffline');
    expect(await invite([{ code: 'FRIEND_BUSY' }, conflict])).toBe('friends.liveFriendBusy');
    expect(await invite([{ code: 'BUSY' }, conflict])).toBe('friends.liveBusy');
    expect(await invite([null, { status: 500, statusText: 'Error' }])).toBe('friends.failed');
  });

  it('shows an invitation once, with its sound, until it is closed', async () => {
    const { store, play, load } = setup();
    await load({ invitation: invitationFrom() });
    expect(store.invitation()!.from).toEqual(BROCK);
    await load({ invitation: invitationFrom() });
    expect(play.mock.calls).toEqual([['friendNotice']]);

    store.closeInvitation();
    store.closeInvitation();
    await load({ invitation: invitationFrom() });
    expect(store.invitation()).toBeNull();
    await load({ invitation: invitationFrom(DAWN, 'other') });
    expect(store.invitation()!.id).toBe('other');
    // It was called off
    await load();
    expect(store.invitation()).toBeNull();
  });

  it('goes into the room on accepting, and only once', async () => {
    const { store, http, live, load } = setup();
    void store.accept();
    await load({ invitation: invitationFrom() });
    void store.accept();
    void store.accept();
    expect(store.answering()).toBe(true);
    http.expectOne(`${LIVE_TRADES_URL}/invitation/accept`).flush({ room: 'room' });
    await settleFriends();
    expect(store.answering()).toBe(false);
    expect(store.invitation()).toBeNull();
    expect(live.rooms).toEqual(['room']);
    // Not over the page until the server says what there is
    expect(store.inside()).toBe(false);
    await load({ room: 'room' });
    expect(live.rooms).toEqual(['room']);
    live.tell({ type: 'trade', ...tableOf() });
    expect(store.inside()).toBe(true);
    expect(store.table()).toEqual(tableOf());
  });

  it('declines, and forgets one that is not there any more', async () => {
    const { store, http, load } = setup();
    const toast = vi.spyOn(TestBed.inject(ToastService), 'error');
    const reject = async (status: number) => {
      void store.reject();
      http
        .expectOne(`${LIVE_TRADES_URL}/invitation/reject`)
        .flush(null, { status, statusText: 'x' });
      await settleFriends();
    };
    await load({ invitation: invitationFrom() });
    await reject(500);
    expect(store.invitation()).not.toBeNull();
    expect(toast).toHaveBeenCalledTimes(1);
    await reject(404);
    http.expectOne(LIVE_TRADES_URL).flush(situationOf());
    expect(store.invitation()).toBeNull();
    expect(toast).toHaveBeenCalledTimes(1);
  });

  it('says what was called off until it is closed', async () => {
    const { store, play, load } = setup();
    await load({ cancelled: [{ id: 'one', friend: BROCK }] });
    await load({
      cancelled: [
        { id: 'one', friend: BROCK },
        { id: 'two', friend: DAWN },
      ],
    });
    expect(store.cancelled().map(({ id }) => id)).toEqual(['one', 'two']);
    expect(play).toHaveBeenCalledTimes(2);
    store.closeCancelled('one');
    await load({ cancelled: [{ id: 'one', friend: BROCK }] });
    // The server has forgotten the second one, but it has not been read
    expect(store.cancelled().map(({ id }) => id)).toEqual(['two']);
  });

  it('offers and confirms what is on screen', async () => {
    const { store, live, load } = setup();
    store.confirm();
    await load({ room: 'room' });
    live.tell({ type: 'trade', ...tableOf() });
    store.offer(1);
    live.tell({ type: 'trade', ...tableOf({ pokemon: PIKACHU_OFFER }, {}, 7) });
    store.confirm();
    expect(live.said).toEqual([
      { type: 'offer', copyId: 1 },
      { type: 'confirm', revision: 7 },
    ]);

    live.tell({ type: 'error', code: 'OFFER_CHANGED' });
    expect(store.error()).toBe('friends.offerChanged');
    live.tell({ type: 'error', code: 'FAILED' });
    expect(store.error()).toBe('friends.failed');
    live.tell({ type: 'error', code: 'COPY_NOT_AVAILABLE' });
    expect(store.error()).toBe('friends.copyNotAvailable');
    store.offer(2);
    expect(store.error()).toBeNull();

    live.cut();
    expect(store.connected()).toBe(false);
    expect(store.inside()).toBe(true);
  });

  it('ends with the animation, and the Box brings what arrived', async () => {
    const { store, http, live, load } = setup();
    await load({ room: 'room' });
    live.tell({
      type: 'trade',
      ...tableOf({ pokemon: PIKACHU_OFFER }, { pokemon: HAUNTER_OFFER }),
    });
    live.tell({
      type: 'traded',
      friend: BROCK,
      sent: { pokemonId: 25, shiny: false, level: 34 },
      received: { copy: copyOf({ id: 9, pokemonId: 94 }), evolvedFrom: 93 },
    });
    expect(live.close).toHaveBeenCalledTimes(1);
    expect(store.table()).toBeNull();
    expect(store.inside()).toBe(true);
    TestBed.tick();
    expect(http.match(CAPTURES_URL).length + http.match(COPIES_URL).length).toBeGreaterThan(0);

    // Another tab may still say there is a room
    await load({ room: 'room' });
    expect(live.rooms).toEqual(['room']);
    store.finish();
    expect(store.inside()).toBe(false);
  });

  it('leaves the room when the friend calls it off, and asks who did', async () => {
    const { store, http, live, load } = setup();
    await load({ room: 'room' });
    live.tell({ type: 'trade', ...tableOf() });
    live.tell({ type: 'cancelled' });
    expect(store.inside()).toBe(false);
    http.expectOne(LIVE_TRADES_URL).flush(situationOf({ cancelled: [{ id: 'a', friend: BROCK }] }));
    await settleFriends();
    expect(store.cancelled()).toHaveLength(1);
  });

  it('calls it off', async () => {
    const { store, live, load } = setup();
    await load({ room: 'room' });
    live.tell({ type: 'trade', ...tableOf() });
    store.cancel();
    expect(live.said).toEqual([{ type: 'cancel' }]);
    expect(live.close).toHaveBeenCalled();
    expect(store.inside()).toBe(false);
  });

  it('says it when the connection is lost for good, but only from the inside', async () => {
    const { store, live, load } = setup();
    const toast = vi.spyOn(TestBed.inject(ToastService), 'error');
    await load({ room: 'room' });
    live.tell({ type: 'error', code: 'ALREADY_OPEN' });
    await load({ room: 'room' });
    live.lose();
    expect(toast).not.toHaveBeenCalled();

    await load({ room: 'room' });
    live.tell({ type: 'trade', ...tableOf() });
    live.tell({ type: 'error', code: 'NO_ROOM' });
    expect(toast).toHaveBeenCalledTimes(1);
    expect(store.inside()).toBe(false);
    expect(live.rooms).toHaveLength(3);
  });

  it('belongs to the session', async () => {
    const { store, http, live, load } = setup();
    await load({ room: 'room', invitation: invitationFrom() });
    live.tell({ type: 'trade', ...tableOf() });
    void store.load();
    const late = http.expectOne(LIVE_TRADES_URL);
    TestBed.inject(SessionStorageService).clear();
    TestBed.tick();
    late.flush(situationOf({ invitation: invitationFrom() }));
    await settleFriends();
    expect(live.close).toHaveBeenCalled();
    expect(store.inside()).toBe(false);
    expect(store.invitation()).toBeNull();
    await store.load();
    http.expectNone(LIVE_TRADES_URL);
  });

  it('asks again with the next signal when the server fails', async () => {
    const { store, http, load } = setup();
    void store.load();
    http.expectOne(LIVE_TRADES_URL).error(new ProgressEvent('error'));
    await settleFriends();
    await load({ invitation: invitationFrom() });
    expect(store.invitation()).not.toBeNull();
  });
});
