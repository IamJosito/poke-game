import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Friend, FriendRequest } from '../../models/friend.model';
import { FRIEND_REQUESTS_URL, FRIENDS_URL } from '../../services/friend.service';
import {
  BRENDAN,
  BRENDAN_REQUEST,
  BROCK,
  DAWN,
  flushFriends,
  settleFriends,
} from '../../testing/friends';
import { snapshotHtml } from '../../testing/html';
import { storeSession } from '../../testing/session';
import { FriendsPanelComponent } from './friends-panel';

describe('FriendsPanelComponent', () => {
  afterEach(() => {
    localStorage.clear();
    document.body.replaceChildren();
  });

  async function setup(friends: Friend[] = [BROCK, DAWN], requests: FriendRequest[] = []) {
    storeSession();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    const fixture = TestBed.createComponent(FriendsPanelComponent);
    // Focus only moves to elements of the document
    document.body.appendChild(fixture.nativeElement);
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    await flushFriends(http, friends, requests);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
      element.querySelector<T>(selector);
    const settle = async () => {
      await settleFriends();
      await fixture.whenStable();
    };
    const press = async (selector: string) => {
      find(selector)!.click();
      await fixture.whenStable();
    };
    const add = async (name: string) => {
      const field = find<HTMLInputElement>('[data-testid="friend-name"]')!;
      field.value = name;
      field.dispatchEvent(new Event('input'));
      await press('[data-testid="add-friend"]');
    };
    const message = () => find('[data-testid="add-message"]')!.textContent!.trim();
    return { fixture, element, find, press, add, message, settle, closed, http };
  }

  const key = (name: string) =>
    new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });

  it('lists who is online and who is not, with their level', async () => {
    const { element, find } = await setup();

    expect(find('[data-testid="friends-count"]')!.textContent!.trim()).toBe('2 / 50');
    expect(
      [...element.querySelectorAll('[data-section]')].map((section) => [
        section.getAttribute('data-section'),
        section.querySelector('b')!.textContent,
      ]),
    ).toEqual([
      ['online', 'Brock'],
      ['offline', 'Dawn'],
    ]);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('invites to add someone when there are no friends', async () => {
    const { find } = await setup([]);
    expect(find('[data-testid="no-friends"]')!.outerHTML).toMatchSnapshot();
  });

  it('sends a request and empties the field', async () => {
    const { find, add, message, settle, http } = await setup();
    await add('  ');
    http.expectNone(FRIEND_REQUESTS_URL);

    await add(' misty ');
    const request = http.expectOne(FRIEND_REQUESTS_URL);
    expect(request.request.body).toEqual({ username: 'misty' });
    request.flush({ requested: 'MISTY', friend: null });
    await settle();

    expect(message()).toBe('Request sent to MISTY.');
    expect(find<HTMLInputElement>('[data-testid="friend-name"]')!.value).toBe('');
  });

  it('tells a new friend who had asked first', async () => {
    const { add, message, settle, http } = await setup();
    await add('brendan');
    http.expectOne(FRIEND_REQUESTS_URL).flush({ requested: null, friend: BRENDAN });
    await settle();
    await flushFriends(http, [BRENDAN, BROCK, DAWN]);
    await settle();
    expect(message()).toBe('You and Brendan are now friends.');
  });

  it('keeps a wrong name to correct it, and forgets the error when typing', async () => {
    const { fixture, find, add, message, settle, http } = await setup();
    await add('misti');
    http.expectOne(FRIEND_REQUESTS_URL).flush(null, { status: 404, statusText: 'Not Found' });
    await settle();

    const field = find<HTMLInputElement>('[data-testid="friend-name"]')!;
    expect(message()).toBe('There is no user with that name.');
    expect(field.value).toBe('misti');
    expect(field.style.borderColor).not.toBe('');

    field.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(message()).toBe('');
    expect(field.style.borderColor).toBe('');
  });

  it('has no room for more than fifty', async () => {
    const many = Array.from({ length: 50 }, (_, index) => ({ ...DAWN, id: index + 10 }));
    const { find, press, message } = await setup(many, [BRENDAN_REQUEST]);

    expect(message()).toBe('You have reached the limit of 50 friends.');
    expect(find<HTMLInputElement>('[data-testid="friend-name"]')!.disabled).toBe(true);
    expect(find<HTMLButtonElement>('[data-testid="add-friend"]')!.disabled).toBe(true);

    await press('[data-testid="requests-tab"]');
    expect(find<HTMLButtonElement>('[data-accept]')!.disabled).toBe(true);
    expect(find('[role="alert"]')!.textContent!.trim()).toBe(
      'You have reached the limit of 50 friends.',
    );
  });

  it('invites a friend who is online to a trade in person', async () => {
    const { find, press, message, http, settle } = await setup();
    await press('[data-friend="3"]');
    const offline = find('[data-testid="live-trade"]')!;
    expect(offline.getAttribute('aria-disabled')).toBe('true');
    expect(offline.textContent).toContain('Offline');
    await press('[data-testid="live-trade"]');
    expect(find('[data-friend-menu]')).not.toBeNull();

    const invite = async (answer: object, status: number) => {
      await press('[data-friend="2"]');
      find('[data-testid="live-trade"]')!.click();
      http.expectOne(`${FRIENDS_URL}/2/live-trades`).flush(answer, { status, statusText: 'x' });
      await settle();
    };
    await invite({ id: 'x', expiresInMs: 60_000 }, 201);
    expect(find('[data-friend-menu]')).toBeNull();
    expect(message()).toBe('You have invited Brock to a trade.');
    await invite({ code: 'FRIEND_BUSY' }, 409);
    expect(message()).toBe('Your friend has another trade going on.');
  });

  it('shows the battles against a friend, and goes back to the menu', async () => {
    const { find, press, http } = await setup();
    await press('[data-friend="2"]');
    await press('[data-testid="battle-history"]');
    http.expectOne(`${FRIENDS_URL}/2/battles`);
    expect(find('app-friend-history h2')!.textContent).toBe('History with Brock');
    expect(find('[data-testid="friends-panel"]')!.classList).toContain('away');

    await press('app-friend-history [data-close-x]');
    expect(find('app-friend-history')).toBeNull();
    expect(document.activeElement).toBe(find('[data-testid="battle-history"]'));
  });

  it('opens the menu of a friend, moves through it and closes it with Escape', async () => {
    const { fixture, find, press, closed } = await setup();
    await press('[data-friend="2"]');

    const card = find('[data-testid="friend-card"]')!;
    const remove = find('[data-testid="remove-friend"]')!;
    expect(find('[data-friend="2"]')!.classList).toContain('pg-sel');
    expect(card.getAttribute('href')).toBe('/friends/2/card');
    expect(document.activeElement).toBe(card);
    expect(find('[data-friend-menu]')!.outerHTML).toMatchSnapshot();

    const options = ['friend-card', 'challenge', 'live-trade', 'ask-trade', 'give-gift'];
    for (const id of [...options, 'battle-history']) {
      expect(document.activeElement).toBe(find(`[data-testid="${id}"]`));
      document.activeElement!.dispatchEvent(key('ArrowDown'));
    }
    expect(document.activeElement).toBe(remove);
    remove.dispatchEvent(key('ArrowDown'));
    expect(document.activeElement).toBe(card);
    card.dispatchEvent(key('Tab'));

    const escape = key('Escape');
    card.dispatchEvent(escape);
    await fixture.whenStable();
    expect(escape.defaultPrevented).toBe(true);
    expect(find('[data-friend-menu]')).toBeNull();
    expect(document.activeElement).toBe(find('[data-friend="2"]'));
    expect(closed).not.toHaveBeenCalled();

    // Also when the focus is not in the menu: the browser tells the dialog
    await press('[data-friend="2"]');
    find('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }));
    await fixture.whenStable();
    expect(find('[data-friend-menu]')).toBeNull();
    expect(closed).not.toHaveBeenCalled();
  });

  it('closes the menu with its row, a click elsewhere or a scroll', async () => {
    const { fixture, find, press } = await setup();
    const open = () => press('[data-friend="2"]');

    await open();
    await open();
    expect(find('[data-friend-menu]')).toBeNull();
    await open();
    await press('h2');
    expect(find('[data-friend-menu]')).toBeNull();
    await open();
    find('.list')!.dispatchEvent(new Event('scroll'));
    await fixture.whenStable();
    expect(find('[data-friend-menu]')).toBeNull();
  });

  it('closes to go to the card of a friend', async () => {
    const { press, closed } = await setup();
    await press('[data-friend="2"]');
    await press('[data-testid="friend-card"]');
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('asks before removing a friend', async () => {
    const { element, find, press, message, settle, http } = await setup();
    await press('[data-friend="2"]');
    await press('[data-testid="remove-friend"]');
    expect(find('app-confirm-dialog h2')!.textContent!.trim()).toBe('Remove Brock?');
    expect(snapshotHtml(find('app-confirm-dialog')!)).toMatchSnapshot();

    await press('app-confirm-dialog .pg-lt');
    expect(find('app-confirm-dialog')).toBeNull();
    // Back to where they were
    expect(document.activeElement).toBe(find('[data-testid="remove-friend"]'));

    await press('[data-testid="remove-friend"]');
    await press('[data-confirm]');
    http.expectOne(`${FRIENDS_URL}/2`).flush(null, { status: 500, statusText: 'Error' });
    await settle();
    expect(message()).toBe('That did not work. Please try again.');

    await press('[data-friend="2"]');
    await press('[data-testid="remove-friend"]');
    await press('[data-confirm]');
    http.expectOne(`${FRIENDS_URL}/2`).flush(null, { status: 204, statusText: 'No Content' });
    await settle();
    await flushFriends(http, [DAWN]);
    await settle();
    expect(element.querySelectorAll('[data-friend]')).toHaveLength(1);
    expect(message()).toBe('');
  });

  it('answers the requests', async () => {
    const { element, find, press, settle, http } = await setup([BROCK], [BRENDAN_REQUEST]);
    await press('[data-testid="requests-tab"]');
    expect(snapshotHtml(find('.list')!)).toMatchSnapshot();

    await press('[data-accept]');
    expect(find<HTMLButtonElement>('[data-reject]')!.disabled).toBe(true);
    http
      .expectOne(`${FRIEND_REQUESTS_URL}/9/accept`)
      .flush({ code: 'OTHER_FRIEND_LIMIT' }, { status: 409, statusText: 'Conflict' });
    await settle();
    await flushFriends(http, [BROCK], [BRENDAN_REQUEST]);
    await settle();
    expect(find('[role="alert"]')!.textContent!.trim()).toBe(
      'They have reached the limit of 50 friends.',
    );

    await press('[data-reject]');
    http
      .expectOne(`${FRIEND_REQUESTS_URL}/9/reject`)
      .flush(null, { status: 204, statusText: 'No Content' });
    await settle();
    await flushFriends(http, [BROCK]);
    await settle();
    expect(element.querySelector('[data-request]')).toBeNull();
    expect(find('[data-testid="no-requests"]')!.outerHTML).toMatchSnapshot();
  });

  it('offers to try again when the friends could not be loaded', async () => {
    storeSession();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(FriendsPanelComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(FRIENDS_URL).flush('boom', { status: 500, statusText: 'Error' });
    await settleFriends();
    await fixture.whenStable();
    const failed = fixture.nativeElement.querySelector('[data-testid="friends-failed"]');

    http.match(() => true);
    failed.querySelector('button').click();
    await flushFriends(http, [BROCK]);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[data-friend="2"]')).not.toBeNull();
  });

  it('closes with the cross, Escape or a click outside, but not with one on its edge', async () => {
    const { find, press, closed } = await setup();
    const dialog = find('dialog')!;
    vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue({ left: 900, top: 62 } as DOMRect);

    dialog.dispatchEvent(new MouseEvent('click', { clientX: 905, clientY: 80, bubbles: true }));
    expect(closed).not.toHaveBeenCalled();

    dialog.dispatchEvent(new MouseEvent('click', { clientX: 100, clientY: 80, bubbles: true }));
    dialog.dispatchEvent(new MouseEvent('click', { clientX: 905, clientY: 10, bubbles: true }));
    const cancel = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(cancel);
    await press('[data-testid="friends-close"]');
    expect(cancel.defaultPrevented).toBe(true);
    expect(closed).toHaveBeenCalledTimes(4);
  });
});
