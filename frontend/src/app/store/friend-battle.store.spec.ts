import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { CHALLENGES_URL, FRIENDS_URL, LIVE_TRADES_URL } from '../services/friend.service';
import { SessionStorageService } from '../services/session-storage.service';
import { ToastService } from '../shared/Toast/toast.service';
import { challengeOf, friendBattleOf } from '../testing/friend-battle';
import { BROCK, flushFriends, settleFriends } from '../testing/friends';
import { fakeLiveConnection, situationOf } from '../testing/live-trade';
import { storeSession } from '../testing/session';
import { FriendBattleStore } from './friend-battle.store';
import { FriendStore } from './friend.store';
import { LiveTradeStore } from './live-trade.store';

describe('FriendBattleStore', () => {
  afterEach(() => localStorage.clear());

  function setup() {
    storeSession();
    const live = fakeLiveConnection();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        live.provider,
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const store = TestBed.inject(FriendBattleStore);
    const errors = () =>
      TestBed.inject(ToastService)
        .toasts()
        .map(({ message }) => message);
    const situation = async (parts: Parameters<typeof situationOf>[0]) => {
      void TestBed.inject(LiveTradeStore).load();
      http.expectOne(LIVE_TRADES_URL).flush(situationOf(parts));
      await settleFriends();
    };
    const inbox = async (challenges = [challengeOf()]) => {
      void TestBed.inject(FriendStore).load();
      await flushFriends(http, [BROCK], [], { challenges });
    };
    return { live, http, store, errors, situation, inbox };
  }

  it('enters the battle that the server says, once, and keeps all that it tells', async () => {
    const { store, live, situation } = setup();
    await situation({ battle: 'battle' });
    await situation({ battle: 'battle' });
    expect(live.rooms).toEqual(['battle']);
    // Nothing on screen until the server lets this tab in
    expect(store.inside()).toBe(false);
    live.tell({ type: 'waiting', room: 'battle', mode: 'even', friend: BROCK });
    expect(store.inside()).toBe(true);
    live.tell({ type: 'battle', ...friendBattleOf({ events: [] }) });
    live.tell({ type: 'battle', ...friendBattleOf({ version: 2, events: [] }) });
    expect(store.told().map(({ version }) => version)).toEqual([1, 2]);
    expect(store.told()[0].endsAt).toBeGreaterThan(performance.now() + 30_000);

    store.act(2, { type: 'switch', index: 1 });
    store.forfeit();
    expect(live.said).toEqual([
      { type: 'act', version: 2, action: { type: 'switch', index: 1 } },
      { type: 'forfeit' },
    ]);
  });

  it('closes the connection with the end, which stays until it is left', async () => {
    const { store, live, situation, errors } = setup();
    await situation({ battle: 'battle' });
    live.tell({
      type: 'battle',
      ...friendBattleOf({ events: [] }, { phase: 'ENDED', outcome: 'WON' }),
    });
    expect(live.close).toHaveBeenCalled();
    live.lose();
    expect(store.inside()).toBe(true);
    expect(errors()).toEqual([]);

    store.leave();
    expect(store.inside()).toBe(false);
    // The server may still name it for a while
    await situation({ battle: 'battle' });
    expect(live.rooms).toEqual(['battle']);
    // Another one takes its place
    await situation({ battle: 'next' });
    expect(live.rooms).toEqual(['battle', 'next']);
  });

  it.each([
    ['the connection is lost', (live: ReturnType<typeof fakeLiveConnection>) => live.lose()],
    ['the room is gone', (live) => live.tell({ type: 'error', code: 'NO_ROOM' })],
  ] as [string, (live: ReturnType<typeof fakeLiveConnection>) => void][])(
    'says so when %s',
    async (_, end) => {
      const { store, live, situation, errors } = setup();
      await situation({ battle: 'battle' });
      live.tell({ type: 'battle', ...friendBattleOf() });
      live.cut();
      expect(store.connected()).toBe(false);
      end(live);
      expect(store.inside()).toBe(false);
      expect(errors()).toEqual([
        'The connection was lost and the battle has been called off without a result.',
      ]);
    },
  );

  it.each([
    [true, 'The battle was called off because of an error. It does not count for anyone.'],
    [false, 'The battle was called off before it began. It does not count for anyone.'],
  ])('says so when it is called off (begun: %s)', async (begun, message) => {
    const { store, live, situation, errors } = setup();
    await situation({ battle: 'battle' });
    if (begun) {
      live.tell({ type: 'battle', ...friendBattleOf() });
    }
    live.tell({ type: 'cancelled' });
    expect(store.inside()).toBe(false);
    expect(errors()).toEqual([message]);
  });

  it('tells what was refused, and leaves it to the tab that is in it', async () => {
    const { store, live, situation, errors } = setup();
    await situation({ battle: 'battle' });
    live.tell({ type: 'battle', ...friendBattleOf() });
    live.tell({ type: 'error', code: 'TOO_LATE' });
    expect(store.refused()).toBe(0);
    live.tell({ type: 'error', code: 'NOT_ALLOWED' });
    expect(store.refused()).toBe(1);
    live.tell({ type: 'error', code: 'ALREADY_OPEN' });
    expect(store.inside()).toBe(false);
    expect(errors()).toEqual([]);
  });

  it('sends a challenge, or says why not', async () => {
    const { store, http } = setup();
    const sent = store.challenge(2, 'even', 7);
    const request = http.expectOne(`${FRIENDS_URL}/2/challenges`);
    expect(request.request.body).toEqual({ mode: 'even', teamId: 7 });
    request.flush({ id: 'x' }, { status: 201, statusText: 'Created' });
    expect(await sent).toBeNull();

    for (const [code, key] of [
      ['FRIEND_OFFLINE', 'friends.liveOffline'],
      ['FRIEND_BUSY', 'friends.challengeFriendBusy'],
      ['NO_TEAM', 'friends.challengeNoTeam'],
      ['?', 'friends.failed'],
    ]) {
      const refused = store.challenge(2, 'normal', null);
      http
        .expectOne(`${FRIENDS_URL}/2/challenges`)
        .flush({ code }, { status: 409, statusText: 'Conflict' });
      expect(await refused).toBe(key);
    }
  });

  it('accepts a challenge and enters its battle, one answer at a time', async () => {
    const { store, http, live, inbox } = setup();
    await inbox();
    const accepted = store.accept('challenge', 7);
    expect(await store.reject('challenge')).toBe(false);
    const request = http.expectOne(`${CHALLENGES_URL}/challenge/accept`);
    expect(request.request.body).toEqual({ teamId: 7 });
    request.flush({ room: 'battle' });
    await settleFriends();
    await flushFriends(http, [BROCK]);
    expect(await accepted).toBe(true);
    expect(live.rooms).toEqual(['battle']);
  });

  it('keeps the challenge with the reason when it cannot be accepted', async () => {
    const { store, http, inbox } = setup();
    await inbox();
    const answer = async (status: number, code: string) => {
      const accepted = store.accept('challenge');
      http
        .expectOne(`${CHALLENGES_URL}/challenge/accept`)
        .flush({ code }, { status, statusText: 'No' });
      await settleFriends();
      await flushFriends(http, [BROCK], [], { challenges: [challengeOf()] });
      return accepted;
    };
    expect(await answer(409, 'FRIEND_NO_TEAM')).toBe(false);
    expect(store.error()).toEqual({ id: 'challenge', key: 'friends.challengeFriendNoTeam' });
    // Called off meanwhile: it is just gone
    expect(await answer(404, '')).toBe(false);
    expect(store.error()).toBeNull();
  });

  it('shows the notice of a challenge until it is closed or out of time', async () => {
    const { store, inbox } = setup();
    const old = challengeOf({ id: 'old', noticeMs: 0 });
    await inbox([old, challengeOf()]);
    expect(store.notices().map(({ id }) => id)).toEqual(['challenge']);
    store.closeNotice('challenge');
    expect(store.notices()).toEqual([]);
    await inbox([old, challengeOf()]);
    expect(store.notices()).toEqual([]);
  });

  it('tells each answer once', async () => {
    const { store, situation } = setup();
    const answers = [{ id: 'a', friend: BROCK, accepted: false }];
    await situation({ answers });
    await situation({ answers });
    expect(store.answers()).toEqual(answers);
    store.closeAnswer('a');
    await situation({ answers });
    expect(store.answers()).toEqual([]);
  });

  it('keeps what was being chosen while the teams are edited', async () => {
    const { store, inbox } = setup();
    await inbox();
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/box?box=2');
    store.startChallenge(2);
    store.chooseMode('normal');
    store.chooseTeam(7);
    expect(store.challenging()).toEqual(BROCK);

    store.editTeams();
    expect(store.challenging()).toBeNull();
    await router.navigateByUrl('/friends/teams');
    await router.navigateByUrl('/friends/teams/new');
    expect(store.returned()).toBe(false);
    await router.navigateByUrl(store.draft()!.from!);
    expect(store.returned()).toBe(true);
    expect(store.challenging()).toEqual(BROCK);
    expect(store.draft()).toMatchObject({ mode: 'normal', teamId: 7, from: null });
    store.takeReturn();
    expect(store.returned()).toBe(false);

    // Going anywhere else is giving up
    store.editTeams();
    await router.navigateByUrl('/shop');
    expect(store.draft()).toBeNull();
  });

  it('goes back to the start from a challenge accepted among the teams', async () => {
    const { store, inbox } = setup();
    await inbox();
    await TestBed.inject(Router).navigateByUrl('/friends/teams');
    store.startAccepting('challenge');
    expect(store.accepting()!.id).toBe('challenge');
    store.editTeams();
    expect(store.draft()!.from).toBe('/');
    store.dropDraft();
    expect(store.accepting()).toBeNull();
  });

  it('forgets everything with the session', async () => {
    const { store, live, situation } = setup();
    await situation({ battle: 'battle' });
    live.tell({ type: 'battle', ...friendBattleOf() });
    TestBed.inject(SessionStorageService).clear();
    TestBed.tick();
    expect(store.inside()).toBe(false);
    expect(live.close).toHaveBeenCalled();
  });
});
