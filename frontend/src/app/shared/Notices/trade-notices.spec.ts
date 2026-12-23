import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { GameActivity } from '../../Minigames/game-activity';
import { LIVE_TRADES_URL } from '../../services/friend.service';
import { NOTICE_FETCH } from '../../services/notice.service';
import { LiveTradeStore } from '../../store/live-trade.store';
import { BROCK, settleFriends } from '../../testing/friends';
import { snapshotHtml } from '../../testing/html';
import { fakeLiveConnection, invitationFrom, situationOf } from '../../testing/live-trade';
import { storeSession } from '../../testing/session';
import { TOAST_DURATION_MS } from '../Toast/toast.service';
import { NoticesComponent } from './notices';

/** The notices of the trades in person */
describe('Notices of live trades', () => {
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
    const store = TestBed.inject(LiveTradeStore);
    const load = async (parts: Parameters<typeof situationOf>[0]) => {
      void store.load();
      http.expectOne(LIVE_TRADES_URL).flush(situationOf(parts));
      await settleFriends();
      TestBed.tick();
    };
    const find = <T extends HTMLElement = HTMLButtonElement>(selector: string) =>
      document.querySelector<T>(selector)!;
    return { fixture, http, store, live, load, find };
  }

  it('shows the invitation with the time left, also over a minigame', async () => {
    const { load, find, http } = await setup();
    TestBed.inject(GameActivity).set(true);
    await load({ invitation: invitationFrom() });
    expect(find('[role="timer"]').getAttribute('aria-label')).toBe('48 seconds left to answer');
    const invitation = find('app-trade-invitation');
    invitation.querySelector('i')!.removeAttribute('style');
    expect(snapshotHtml(invitation)).toMatchSnapshot();

    find('[data-accept-invitation]').click();
    TestBed.tick();
    expect(find('[data-reject-invitation]').disabled).toBe(true);
    http.expectOne(`${LIVE_TRADES_URL}/invitation/accept`).flush({ room: 'room' });
  });

  it('can be declined or just closed', async () => {
    const { load, find, http, store } = await setup();
    await load({ invitation: invitationFrom() });
    find('[data-reject-invitation]').click();
    http.expectOne(`${LIVE_TRADES_URL}/invitation/reject`).flush(null);
    await settleFriends();
    await load({ invitation: invitationFrom(BROCK, 'again') });
    find('[data-close-invitation]').click();
    TestBed.tick();
    expect(store.invitation()).toBeNull();
    expect(find('app-trade-invitation')).toBeNull();
  });

  it('goes away when its time runs out', async () => {
    const { load, find } = await setup();
    await load({ invitation: { ...invitationFrom(), remainingMs: 300 } });
    expect(find('[role="timer"]').textContent!.trim()).toBe('0:01');
    await vi.waitFor(() => {
      TestBed.tick();
      expect(find('app-trade-invitation')).toBeNull();
    });
  });

  it('says that the friend called it off, for a while', async () => {
    const { load, find, store } = await setup();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    void store.load();
    TestBed.inject(HttpTestingController)
      .expectOne(LIVE_TRADES_URL)
      .flush(situationOf({ cancelled: [{ id: 'one', friend: BROCK }] }));
    await vi.advanceTimersByTimeAsync(0);
    TestBed.tick();
    expect(snapshotHtml(find('app-trade-cancelled'))).toMatchSnapshot();
    vi.advanceTimersByTime(TOAST_DURATION_MS);
    TestBed.tick();
    expect(find('app-trade-cancelled')).toBeNull();
    vi.useRealTimers();
    await load({ cancelled: [{ id: 'two', friend: BROCK }] });
    find('[data-close-cancelled]').click();
    TestBed.tick();
    expect(find('app-trade-cancelled')).toBeNull();
  });

  it('can be pressed over the dialogs, whichever is open', async () => {
    const { fixture, load, find } = await setup();
    const open = (id: string) => {
      const dialog = document.createElement('dialog');
      dialog.id = id;
      dialog.setAttribute('open', '');
      return document.body.appendChild(dialog);
    };
    const first = open('first');
    await load({ invitation: invitationFrom() });
    const place = () => find('[appOverDialogs]').parentElement;
    expect(place()).toBe(first);

    const second = open('second');
    await vi.waitFor(() => expect(place()).toBe(second));
    const pressed = vi.fn();
    second.addEventListener('click', pressed);
    find('app-trade-invitation b').click();
    expect(pressed).not.toHaveBeenCalled();

    // Closed with the notice inside
    second.remove();
    await vi.waitFor(() => expect(place()).toBe(first));
    first.remove();
    await vi.waitFor(() => expect(place()).toBe(fixture.nativeElement));
    find('[data-close-invitation]').click();
    TestBed.tick();
    expect(find('[appOverDialogs]')).toBeNull();
  });
});
