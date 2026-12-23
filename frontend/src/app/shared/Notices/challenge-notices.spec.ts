import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CHALLENGES_URL, LIVE_TRADES_URL } from '../../services/friend.service';
import { NOTICE_FETCH } from '../../services/notice.service';
import { SoundService } from '../../sound/sound.service';
import { FriendBattleStore } from '../../store/friend-battle.store';
import { FriendStore } from '../../store/friend.store';
import { LiveTradeStore } from '../../store/live-trade.store';
import { challengeOf, friendBattleOf } from '../../testing/friend-battle';
import { BROCK, flushFriends, settleFriends } from '../../testing/friends';
import { snapshotHtml } from '../../testing/html';
import { fakeLiveConnection, invitationFrom, situationOf } from '../../testing/live-trade';
import { storeSession } from '../../testing/session';
import { NoticesComponent } from './notices';

/** The notices of the battles between friends */
describe('Notices of challenges', () => {
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
    document.body.replaceChildren();
  });

  async function setup() {
    storeSession();
    const live = fakeLiveConnection();
    TestBed.configureTestingModule({
      imports: [NoticesComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        live.provider,
        { provide: NOTICE_FETCH, useValue: () => new Promise(() => undefined) },
      ],
    });
    await TestBed.compileComponents();
    const fixture = TestBed.createComponent(NoticesComponent);
    document.body.appendChild(fixture.nativeElement);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    const store = TestBed.inject(FriendBattleStore);
    const inbox = async (challenges = [challengeOf()]) => {
      void TestBed.inject(FriendStore).load();
      await flushFriends(http, [BROCK], [], { challenges });
      TestBed.tick();
    };
    const situation = async (parts: Parameters<typeof situationOf>[0]) => {
      void TestBed.inject(LiveTradeStore).load();
      http.expectOne(LIVE_TRADES_URL).flush(situationOf(parts));
      await settleFriends();
      TestBed.tick();
    };
    const find = <T extends HTMLElement = HTMLButtonElement>(selector: string) =>
      document.querySelector<T>(selector)!;
    return { http, store, live, inbox, situation, find };
  }

  it('shows a challenge for as long as the server says, and leaves it among the requests', async () => {
    const { inbox, find, store } = await setup();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const loading = inbox([challengeOf({ noticeMs: 4000 })]);
    await vi.advanceTimersByTimeAsync(0);
    await loading;
    expect(snapshotHtml(find('app-challenge-notice'))).toMatchSnapshot();
    vi.advanceTimersByTime(3900);
    expect(store.notices()).toHaveLength(1);
    vi.advanceTimersByTime(200);
    TestBed.tick();
    expect(find('app-challenge-notice')).toBeNull();
    expect(TestBed.inject(FriendStore).challenges()).toHaveLength(1);
  });

  it('accepts a normal one at once, and closes or asks for the team of an even one', async () => {
    const { inbox, find, http, store } = await setup();
    await inbox([challengeOf({ mode: 'normal' }), challengeOf({ id: 'even' })]);
    expect(find('app-challenge-notice').textContent).toContain('to a normal battle.');
    find('app-challenge-notice [data-accept-challenge]').click();
    http
      .expectOne(`${CHALLENGES_URL}/challenge/accept`)
      .flush({ code: 'FRIEND_NO_TEAM' }, { status: 409, statusText: 'Conflict' });
    await settleFriends();
    await inbox([challengeOf({ mode: 'normal' }), challengeOf({ id: 'even' })]).catch(() => 0);
    TestBed.tick();
    expect(store.error()!.key).toBe('friends.challengeFriendNoTeam');
    find('[data-close-challenge]').click();
    TestBed.tick();
    expect(store.notices().map(({ id }) => id)).toEqual(['even']);
  });

  it('tells the answer to a challenge in green or red, with its sound', async () => {
    const { situation, find } = await setup();
    const play = vi.spyOn(TestBed.inject(SoundService), 'play');
    await situation({
      answers: [
        { id: 'a', friend: BROCK, accepted: true },
        { id: 'b', friend: BROCK, accepted: false },
      ],
    });
    expect(play.mock.calls).toEqual([['friendNotice']]);
    const text = (kind: string) =>
      find(`[data-answer="${kind}"] p`).textContent!.replace(/\s+/g, ' ').trim();
    expect(text('CHALLENGE_ACCEPTED')).toBe('Brock has accepted your challenge.');
    expect(text('CHALLENGE_REJECTED')).toBe('Brock has declined your challenge.');
    find('[data-close-answer]').click();
    TestBed.tick();
    expect(find('[data-answer="CHALLENGE_ACCEPTED"]')).toBeNull();
  });

  it('interrupts no battle against a friend, not even with its end on screen', async () => {
    const { situation, inbox, live, find, store } = await setup();
    await situation({ battle: 'battle', invitation: invitationFrom() });
    live.tell({ type: 'battle', ...friendBattleOf({}, { phase: 'ENDED', outcome: 'WON' }) });
    await inbox();
    expect(find('app-challenge-notice')).toBeNull();
    expect(find('app-trade-invitation')).toBeNull();
    store.leave();
    TestBed.tick();
    expect(find('app-challenge-notice')).not.toBeNull();
    expect(find('app-trade-invitation')).not.toBeNull();
  });
});
