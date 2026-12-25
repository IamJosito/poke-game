import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Friend, FriendGroup, FriendRequest } from '../../models/friend.model';
import { FRIEND_GROUPS_URL, FRIEND_REQUESTS_URL, FRIENDS_URL } from '../../services/friend.service';
import {
  BRENDAN,
  BRENDAN_REQUEST,
  BROCK,
  DAWN,
  FAVOURITES,
  flushFriends,
  RIVALS,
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

  async function setup(
    friends: Friend[] = [BROCK, DAWN],
    requests: FriendRequest[] = [],
    groups: FriendGroup[] = [],
  ) {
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
    await flushFriends(http, friends, requests, {}, groups);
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
    const type = async (text: string) => {
      const field = find<HTMLInputElement>('[data-testid="friends-field"]')!;
      field.value = text;
      field.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    const submit = async (text: string) => {
      await type(text);
      await press('[data-testid="friends-submit"]');
    };
    const add = async (name: string) => {
      await press('[data-testid="tool-add"]');
      await submit(name);
    };
    const message = () => find('[data-testid="friends-message"]')!.textContent!.trim();
    /** The groups on screen, with their counter and who is seen in each one */
    const list = () =>
      [...element.querySelectorAll('[data-group]')].map((section) => [
        section.querySelector('[data-toggle]')!.textContent!.replace(/\s+/g, ' ').trim(),
        ...[...section.querySelectorAll('[data-friend] b')].map((name) => name.textContent),
      ]);
    return {
      fixture,
      element,
      find,
      press,
      type,
      submit,
      add,
      message,
      list,
      settle,
      closed,
      http,
    };
  }

  const key = (name: string) =>
    new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });

  /** Brock in «Rivals» and the others in «General», with «Favourites» empty */
  const grouped = () => setup([BRENDAN, { ...BROCK, groupId: 5 }, DAWN], [], [RIVALS, FAVOURITES]);

  it('lists the groups with who is online first, and «General» the last', async () => {
    const { element, find, list } = await grouped();

    expect(find('[data-testid="friends-count"]')!.textContent!.trim()).toBe('3 / 50');
    expect(list()).toEqual([
      ['Rivals(1/1)', 'Brock'],
      ['Favourites(0/0)'],
      ['General(1/2)', 'Brendan', 'Dawn'],
    ]);
    expect(find('[data-group="6"] [data-empty-group]')).not.toBeNull();
    // «General» cannot be changed
    expect(find('[data-group="general"] [data-group-options]')).toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('folds the groups and hides who is offline, also the next time', async () => {
    const { press, find, list, fixture } = await grouped();
    await press('[data-group="5"] [data-toggle]');
    expect(list()[0]).toEqual(['Rivals(1/1)']);

    await press('[data-testid="list-options"]');
    expect(find('[data-list-menu]')!.outerHTML).toMatchSnapshot();
    expect(document.activeElement).toBe(find('[data-testid="unfold-all"]'));
    await press('[data-testid="toggle-offline"]');
    // The counter still has everyone
    expect(list()[2]).toEqual(['General(1/2)', 'Brendan']);
    expect(document.activeElement).toBe(find('[data-testid="list-options"]'));

    fixture.destroy();
    TestBed.resetTestingModule();
    const again = await grouped();
    expect(again.list()).toEqual([
      ['Rivals(1/1)'],
      ['Favourites(0/0)'],
      ['General(1/2)', 'Brendan'],
    ]);
    await again.press('[data-testid="list-options"]');
    expect(again.find('[data-testid="toggle-offline"]')!.textContent!.trim()).toBe(
      'Show offline friends',
    );
    await again.press('[data-testid="fold-all"]');
    expect(again.element.querySelectorAll('[data-friend], [data-empty-group]')).toHaveLength(0);
    await again.press('[data-testid="list-options"]');
    await again.press('[data-testid="unfold-all"]');
    expect(again.list()[0]).toEqual(['Rivals(1/1)', 'Brock']);
  });

  it('finds a friend by name, also in a folded group', async () => {
    const { press, type, find, list } = await grouped();
    await press('[data-group="5"] [data-toggle]');

    await type(' BRO ');
    expect(list()).toEqual([['Rivals(1/1)', 'Brock']]);
    // They stay open while searching, and folding is for later
    await press('[data-group="5"] [data-toggle]');
    expect(list()).toEqual([['Rivals(1/1)', 'Brock']]);

    await type('misty');
    expect(find('[data-testid="no-match"]')!.outerHTML).toMatchSnapshot();
    await press('[data-testid="tool-add"]');
    expect(list()).toHaveLength(3);
    expect(list()[0]).toEqual(['Rivals(1/1)']);
  });

  it('creates a group, and keeps a repeated name to correct it', async () => {
    const { press, submit, find, message, settle, http, list } = await setup();
    await press('[data-testid="tool-create"]');
    const field = find<HTMLInputElement>('[data-testid="friends-field"]')!;
    expect(field.maxLength).toBe(20);
    expect(find('[data-testid="tool-name"]')!.textContent).toBe('Create group');

    await submit('general');
    http
      .expectOne(FRIEND_GROUPS_URL)
      .flush({ code: 'GROUP_NAME_TAKEN' }, { status: 409, statusText: 'Conflict' });
    await settle();
    expect(message()).toBe('You already have a group with that name.');
    expect(field.value).toBe('general');

    await submit('Rivals');
    http.expectOne(FRIEND_GROUPS_URL).flush(RIVALS);
    await settle();
    await flushFriends(http, [BROCK], [], {}, [RIVALS]);
    await settle();
    expect(message()).toBe('Group created.');
    expect(field.value).toBe('');
    expect(list()).toEqual([['Rivals(0/0)'], ['General(1/1)', 'Brock']]);
  });

  it('says why there cannot be another group, without the number', async () => {
    const groups = Array.from({ length: 10 }, (_, id) => ({ id: id + 1, name: `Group ${id}` }));
    const { fixture, press, find } = await setup([BROCK], [], groups);
    const create = find<HTMLButtonElement>('[data-testid="tool-create"]')!;
    expect(create.getAttribute('aria-disabled')).toBe('true');
    // Focusable, for the keyboard
    expect(create.disabled).toBe(false);

    create.dispatchEvent(new Event('focusin'));
    await fixture.whenStable();
    expect(find('app-tooltip')!.textContent!.trim()).toBe('Group limit reached');
    await press('[data-testid="tool-create"]');
    expect(find('[data-testid="tool-name"]')!.textContent).toBe('Find a friend');
  });

  it('renames a group with the same field', async () => {
    const { press, submit, find, message, settle, http, list } = await grouped();
    await press('[data-group="5"] [data-group-options]');
    expect(find('[data-group-menu]')!.outerHTML).toMatchSnapshot();
    await press('[data-testid="rename-group"]');
    const field = find<HTMLInputElement>('[data-testid="friends-field"]')!;
    expect(field.value).toBe('Rivals');
    expect(document.activeElement).toBe(field);

    await submit('Nemesis');
    const request = http.expectOne(`${FRIEND_GROUPS_URL}/5`);
    expect(request.request.body).toEqual({ name: 'Nemesis' });
    request.flush({ id: 5, name: 'Nemesis' });
    await settle();
    await flushFriends(http, [{ ...BROCK, groupId: 5 }], [], {}, [{ id: 5, name: 'Nemesis' }]);
    await settle();
    expect(list()[0]).toEqual(['Nemesis(1/1)', 'Brock']);
    expect(message()).toBe('');
    expect(find('[data-testid="tool-name"]')!.textContent).toBe('Find a friend');
  });

  it('asks before deleting a group', async () => {
    const { press, find, message, settle, http, list } = await grouped();
    const ask = async () => {
      await press('[data-group="5"] [data-group-options]');
      await press('[data-testid="delete-group"]');
    };
    await ask();
    expect(snapshotHtml(find('app-confirm-dialog')!)).toMatchSnapshot();
    await press('app-confirm-dialog .pg-lt');
    expect(find('app-confirm-dialog')).toBeNull();
    expect(document.activeElement).toBe(find('[data-group="5"] [data-group-options]'));

    await ask();
    await press('[data-confirm]');
    http
      .expectOne(`${FRIEND_GROUPS_URL}/5`)
      .flush(null, { status: 500, statusText: 'Internal Server Error' });
    await settle();
    expect(message()).toBe('That did not work. Please try again.');

    await ask();
    await press('[data-confirm]');
    http.expectOne(`${FRIEND_GROUPS_URL}/5`).flush(null);
    await settle();
    await flushFriends(http, [BROCK]);
    await settle();
    expect(list()).toEqual([['General(1/1)', 'Brock']]);
    expect(message()).toBe('');
  });

  it('moves a friend from their menu', async () => {
    const { press, find, message, settle, http, list } = await grouped();
    const open = async () => {
      await press('[data-friend="2"]');
      await press('[data-testid="move-friend"]');
    };
    await open();
    expect(find('[data-move-menu]')!.outerHTML).toMatchSnapshot();
    await press('[data-testid="menu-back"]');
    expect(document.activeElement).toBe(find('[data-testid="move-friend"]'));

    // Where they are already
    await press('[data-testid="move-friend"]');
    await press('[data-target="5"]');
    expect(find('[data-move-menu]')).toBeNull();
    http.expectNone(`${FRIENDS_URL}/2/group`);

    await open();
    await press('[data-target="general"]');
    expect(message()).toBe('Brock is now in General.');
    expect(list()[2]).toEqual(['General(2/3)', 'Brendan', 'Brock', 'Dawn']);
    expect(document.activeElement).toBe(find('[data-friend="2"]'));
    const request = http.expectOne(`${FRIENDS_URL}/2/group`);
    expect(request.request.body).toEqual({ groupId: null });
    request.flush('boom', { status: 500, statusText: 'Error' });
    await settle();
    await flushFriends(http, [BRENDAN, { ...BROCK, groupId: 5 }, DAWN], [], {}, [RIVALS]);
    await settle();
    expect(message()).toBe('That did not work. Please try again.');
    expect(list()[0]).toEqual(['Rivals(1/1)', 'Brock']);
  });

  it('adds several friends to a group, and takes them back to where they were', async () => {
    const { press, find, element, settle, http, list } = await grouped();
    await press('[data-group="6"] [data-group-options]');
    await press('[data-testid="add-friends"]');
    expect(find('[data-pick-menu]')!.outerHTML).toMatchSnapshot();

    await press('[data-pick="2"]');
    await press('[data-pick="3"]');
    expect(list().slice(0, 2)).toEqual([['Rivals(0/0)'], ['Favourites(1/2)', 'Brock', 'Dawn']]);
    // They stay in the menu, where it says their group before
    expect(element.querySelectorAll('[data-pick]')).toHaveLength(3);
    expect(find('[data-pick="2"]')!.getAttribute('aria-checked')).toBe('true');
    expect(find('[data-pick="2"]')!.textContent).toContain('Rivals');
    await press('[data-pick="2"]');
    expect(list()[0]).toEqual(['Rivals(1/1)', 'Brock']);

    const sent: unknown[] = [];
    for (const id of [2, 3, 2]) {
      const request = http.expectOne(`${FRIENDS_URL}/${id}/group`);
      sent.push(request.request.body);
      request.flush(null);
      await settle();
    }
    expect(sent).toEqual([{ groupId: 6 }, { groupId: 6 }, { groupId: 5 }]);
  });

  it('has nobody to add when they are all in the group', async () => {
    const { press, find } = await setup([{ ...BROCK, groupId: 5 }], [], [RIVALS]);
    await press('[data-group-options]');
    await press('[data-testid="add-friends"]');
    expect(find('[data-testid="all-in-group"]')!.textContent!.trim()).toBe(
      'All your friends are already in this group.',
    );
    await press('[data-testid="menu-back"]');
    expect(find('[data-group-menu]')).not.toBeNull();
  });

  it('drags a friend to another group, and a click still opens their options', async () => {
    const { fixture, press, find, message, list, http, closed } = await grouped();
    let under: Element | null = null;
    document.elementFromPoint = () => under;
    const send = async (type: string, x: number, target: EventTarget = window) => {
      const event = new MouseEvent(type, { clientX: x, clientY: 100, bubbles: true });
      target.dispatchEvent(Object.assign(event, { pointerId: 1, pointerType: 'mouse' }));
      await fixture.whenStable();
    };
    const row = () => find('[data-friend="2"]')!;

    // Over its own group nothing is marked, and nothing changes
    under = find('[data-group="5"]');
    await send('pointerdown', 10, row());
    await send('pointermove', 60);
    expect(row().classList).toContain('lifted');
    expect(find('[data-testid="ghost"]')!.textContent).toContain('Brock');
    expect(find('.group.over')).toBeNull();
    // Escape is for the drag
    find('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }));
    await fixture.whenStable();
    expect(find('[data-testid="ghost"]')).toBeNull();
    expect(closed).not.toHaveBeenCalled();
    await send('pointerup', 60);

    await send('pointerdown', 10, row());
    under = find('[data-group="6"]');
    await send('pointermove', 60);
    expect(find('.group.over')!.getAttribute('data-group')).toBe('6');
    await send('pointerup', 60);
    expect(message()).toBe('Brock is now in Favourites.');
    expect(list()[1]).toEqual(['Favourites(1/1)', 'Brock']);
    http.expectOne(`${FRIENDS_URL}/2/group`);
    // The click of letting go
    await press('[data-friend="2"]');
    expect(find('[data-friend-menu]')).toBeNull();

    await send('pointerdown', 10, row());
    await send('pointerup', 10);
    await press('[data-friend="2"]');
    expect(find('[data-friend-menu]')).not.toBeNull();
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
    expect(find<HTMLInputElement>('[data-testid="friends-field"]')!.value).toBe('');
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

    const field = find<HTMLInputElement>('[data-testid="friends-field"]')!;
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

    expect(message()).toBe('');
    await press('[data-testid="tool-add"]');
    expect(message()).toBe('You have reached the limit of 50 friends.');
    expect(find<HTMLInputElement>('[data-testid="friends-field"]')!.disabled).toBe(true);
    expect(find<HTMLButtonElement>('[data-testid="friends-submit"]')!.disabled).toBe(true);

    await press('[data-testid="requests-tab"]');
    expect(find<HTMLButtonElement>('[data-accept]')!.disabled).toBe(true);
    expect(find('[role="alert"]')!.textContent!.trim()).toBe(
      'You have reached the limit of 50 friends.',
    );
  });

  it('says what each friend is doing, and counts again how long ago they left', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    try {
      vi.setSystemTime('2026-12-22T10:05:30Z');
      const { find, element, fixture } = await setup([
        { ...BROCK, activity: 'reflex' },
        { ...DAWN, lastSeen: '2026-12-22T10:00:00Z' },
      ]);
      const status = (id: number) =>
        element.querySelector(`[data-friend="${id}"] [data-status]`)!.textContent;
      expect([status(2), status(3)]).toEqual(['Playing Quick reflexes', 'Last online 5 min ago']);
      expect(find('[data-friend="3"]')!.ariaLabel).toBe('Dawn, Last online 5 min ago, level 12');

      vi.advanceTimersByTime(60_000);
      await fixture.whenStable();
      expect(status(3)).toBe('Last online 6 min ago');
      const stop = vi.spyOn(globalThis, 'clearInterval');
      fixture.destroy();
      expect(stop).toHaveBeenCalledTimes(1);
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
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
    expect(find('[data-friend="2"]')!.getAttribute('aria-expanded')).toBe('true');
    expect(card.getAttribute('href')).toBe('/friends/2/card');
    expect(document.activeElement).toBe(card);
    expect(find('[data-friend-menu]')!.outerHTML).toMatchSnapshot();

    const options = ['friend-card', 'challenge', 'live-trade', 'ask-trade', 'give-gift'];
    for (const id of [...options, 'battle-history', 'move-friend']) {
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

  it('closes the menu with a click anywhere else', async () => {
    const { find, press, closed } = await setup();
    await press('[data-friend="2"]');
    await press('[data-testid="close-menu"]');
    expect(find('[data-friend-menu]')).toBeNull();
    expect(document.activeElement).toBe(find('[data-friend="2"]'));
    expect(closed).not.toHaveBeenCalled();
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
