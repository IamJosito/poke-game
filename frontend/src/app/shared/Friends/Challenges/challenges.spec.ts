import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { loadWholeCatalog } from '../../../testing/catalog';
import { Challenge } from '../../../models/friend-battle.model';
import { FriendTeam } from '../../../models/friend-team.model';
import { COPIES_URL } from '../../../services/capture.service';
import { FRIEND_TEAMS_URL } from '../../../services/friend-team.service';
import { CHALLENGES_URL, FRIENDS_URL } from '../../../services/friend.service';
import { FriendBattleStore } from '../../../store/friend-battle.store';
import { copyOf } from '../../../testing/captures';
import { challengeOf } from '../../../testing/friend-battle';
import { FIRE_TEAM, GRASS_TEAM } from '../../../testing/friend-teams';
import { BROCK, DAWN, settleFriends } from '../../../testing/friends';
import { snapshotHtml } from '../../../testing/html';
import { fakeImages } from '../../../testing/image';
import { fakeLiveConnection } from '../../../testing/live-trade';
import { storeSession } from '../../../testing/session';
import { FriendsButtonComponent } from '../friends-button';
import { FriendsPanelComponent } from '../friends-panel';
import { AcceptChallengeComponent } from './accept-challenge';

describe('Challenges between friends', () => {
  afterEach(() => {
    localStorage.clear();
    document.body.replaceChildren();
  });

  const TEAM = [
    copyOf({ id: 2, pokemonId: 94, slot: null, box: null, teamSlot: 1 }),
    copyOf({ id: 1, pokemonId: 25, slot: null, box: null, teamSlot: 0 }),
  ];
  type Data = { teams?: FriendTeam[]; copies?: typeof TEAM; challenges?: Challenge[] };

  async function configure({
    teams = [FIRE_TEAM, GRASS_TEAM],
    copies = TEAM,
    challenges = [],
  }: Data) {
    storeSession();
    const live = fakeLiveConnection();
    TestBed.configureTestingModule({
      imports: [FriendsButtonComponent],
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        fakeImages({ automatic: true }).provider,
        live.provider,
      ],
    });
    await loadWholeCatalog();
    const http = TestBed.inject(HttpTestingController);
    const store = TestBed.inject(FriendBattleStore);
    const settle = async () => {
      for (let turn = 0; turn < 3; turn++) {
        TestBed.tick();
        http
          .match(FRIENDS_URL)
          .forEach((request) => request.flush({ friends: [BROCK, DAWN], limit: 50, groups: [] }));
        http.match(`${FRIENDS_URL}/inbox`).forEach((request) =>
          request.flush({
            ...{ friendRequests: [], trades: [], gifts: [], sent: [] },
            ...{ challenges, count: challenges.length },
          }),
        );
        http
          .match(COPIES_URL)
          .forEach((request) => request.flush({ copies, boxSize: 30, boxes: 40 }));
        http.match(FRIEND_TEAMS_URL).forEach((request) => request.flush({ teams, limit: 8 }));
        await settleFriends();
      }
      TestBed.tick();
    };
    const find = <T extends HTMLElement = HTMLButtonElement>(selector: string) =>
      document.querySelector<T>(selector)!;
    const press = async (selector: string) => {
      find(selector).click();
      await settle();
    };
    return { http, store, settle, find, press, live };
  }

  async function panel(data: Data = {}) {
    const tools = await configure(data);
    const fixture = TestBed.createComponent(FriendsPanelComponent);
    document.body.appendChild(fixture.nativeElement);
    await tools.settle();
    return tools;
  }

  async function dialog(data: Data = {}) {
    const tools = await panel(data);
    await tools.press('[data-friend="2"]');
    await tools.press('[data-testid="challenge"]');
    return tools;
  }

  it('offers both modes with their teams, the even one first', async () => {
    const { find } = await dialog();
    expect(find('[data-mode="even"]').getAttribute('aria-pressed')).toBe('true');
    expect(find('[data-even-team]').textContent!.trim()).toBe('Fire team (3/3)');
    expect(
      snapshotHtml(find('app-challenge-dialog')).replace(/select-menu-\d+/g, 'select-menu'),
    ).toMatchSnapshot();
  });

  it('sends the mode and the team chosen, and goes back to the list', async () => {
    const { press, find, http, settle } = await dialog();
    await press('[data-even-team] [data-select-trigger]');
    await press('[data-option="2"]');
    await press('[data-send-challenge]');
    const request = http.expectOne(`${FRIENDS_URL}/2/challenges`);
    expect(request.request.body).toEqual({ mode: 'even', teamId: 2 });
    expect(find('[data-send-challenge]').disabled).toBe(true);
    request.flush({ code: 'FRIEND_BUSY' }, { status: 409, statusText: 'Conflict' });
    await settle();
    expect(find('[role="alert"]').textContent).toContain('is in a trade or in another battle');

    await press('[data-mode="normal"]');
    await press('[data-send-challenge]');
    const again = http.expectOne(`${FRIENDS_URL}/2/challenges`);
    expect(again.request.body).toEqual({ mode: 'normal', teamId: null });
    again.flush({ id: 'x' });
    await settle();
    expect(find('app-challenge-dialog')).toBeNull();
    expect(find('[data-friend-menu]')).toBeNull();
    expect(find('[data-testid="friends-message"]').textContent!.trim()).toBe(
      'You have challenged Brock to a battle.',
    );
  });

  it('has only the normal mode without saved teams, and none without any', async () => {
    const { find } = await dialog({ teams: [] });
    expect(find('[data-mode="even"]').disabled).toBe(true);
    expect(find('[data-mode="even"]').textContent).toContain('No saved teams');
    expect(find('[data-mode="normal"]').getAttribute('aria-pressed')).toBe('true');
    expect(find('[data-send-challenge]').disabled).toBe(false);

    TestBed.resetTestingModule();
    document.body.replaceChildren();
    const none = await dialog({ teams: [], copies: [copyOf({ id: 9 })] });
    expect(none.find('[data-mode="normal"]').textContent).toContain('No team');
    expect(none.find('[data-send-challenge]').disabled).toBe(true);
  });

  it('goes back to the menu without sending, and is not for who is offline', async () => {
    const { press, find } = await dialog();
    await press('app-challenge-dialog [data-cancel]');
    expect(document.activeElement).toBe(find('[data-testid="challenge"]'));
    await press('[data-friend="3"]');
    expect(find('[data-testid="challenge"]').textContent).toContain('Offline');
    await press('[data-testid="challenge"]');
    expect(find('app-challenge-dialog')).toBeNull();
  });

  it('is there again, in its panel, on coming back from the teams', async () => {
    const { settle, find, press, store } = await configure({});
    // The panel is a deferred block
    await TestBed.compileComponents();
    const fixture = TestBed.createComponent(FriendsButtonComponent);
    document.body.appendChild(fixture.nativeElement);
    await settle();
    await press('[data-testid="friends-button"]');
    await vi.waitFor(async () => {
      await settle();
      expect(find('[data-friend="2"]')).not.toBeNull();
    });
    await press('[data-friend="2"]');
    await press('[data-testid="challenge"]');
    await press('[data-mode="normal"]');
    await press('[data-edit-teams]');
    expect(TestBed.inject(Router).url).toBe('/friends/teams');
    expect(find('app-challenge-dialog')).toBeNull();
    fixture.componentInstance['open'].set(false);
    await settle();

    await TestBed.inject(Router).navigateByUrl(store.draft()!.from!);
    await settle();
    await vi.waitFor(async () => {
      await settle();
      expect(find('app-challenge-dialog [data-mode="normal"]')).not.toBeNull();
    });
    expect(find('[data-mode="normal"]').getAttribute('aria-pressed')).toBe('true');
    expect(find('[data-friend-menu]')).not.toBeNull();
  });

  it('lists the challenges among the requests, to accept or decline them', async () => {
    const even = challengeOf();
    const normal = challengeOf({ id: 'normal', mode: 'normal' });
    const { press, find, http, store, settle } = await panel({ challenges: [even, normal] });
    await press('[data-testid="requests-tab"]');
    expect(snapshotHtml(find('.list'))).toMatchSnapshot();

    await press('[data-challenge="normal"] [data-accept-challenge]');
    http
      .expectOne(`${CHALLENGES_URL}/normal/accept`)
      .flush({ code: 'BUSY' }, { status: 409, statusText: 'Conflict' });
    await settle();
    expect(find('[data-challenge="normal"] [role="alert"]').textContent).toContain('Finish the');

    await press('[data-challenge="normal"] [data-reject-challenge]');
    http.expectOne(`${CHALLENGES_URL}/normal/reject`).flush(null);
    await settle();
    // An even one asks for the team first
    await press('[data-challenge="challenge"] [data-accept-challenge]');
    expect(store.accepting()!.id).toBe('challenge');
    http.expectNone(`${CHALLENGES_URL}/challenge/accept`);
  });

  it('cannot accept a normal one without a team', async () => {
    const { press, find } = await panel({
      copies: [copyOf({ id: 9 })],
      challenges: [challengeOf({ mode: 'normal' })],
    });
    await press('[data-testid="requests-tab"]');
    expect(find('[data-accept-challenge]').disabled).toBe(true);
    expect(find('[data-accept-challenge]').textContent!.trim()).toBe('No team');
  });

  async function accepting(data: Data = {}) {
    const tools = await configure(data);
    const fixture = TestBed.createComponent(AcceptChallengeComponent);
    fixture.componentRef.setInput('challenge', challengeOf());
    document.body.appendChild(fixture.nativeElement);
    await tools.settle();
    return tools;
  }

  it('accepts an even one with the team chosen', async () => {
    const { find, press, http, settle, live } = await accepting();
    expect(
      snapshotHtml(find('dialog')).replace(/select-menu-\d+/g, 'select-menu'),
    ).toMatchSnapshot();
    await press('[data-accept-challenge]');
    const request = http.expectOne(`${CHALLENGES_URL}/challenge/accept`);
    expect(request.request.body).toEqual({ teamId: 1 });
    request.flush({ code: 'FRIEND_BUSY' }, { status: 409, statusText: 'Conflict' });
    await settle();
    expect(find('[role="alert"]').textContent).toContain('is in a trade or in another battle');
    await press('[data-accept-challenge]');
    http.expectOne(`${CHALLENGES_URL}/challenge/accept`).flush({ room: 'battle' });
    await settle();
    expect(live.rooms).toEqual(['battle']);
  });

  it('asks to create a team when there are none', async () => {
    const { find } = await accepting({ teams: [] });
    expect(find('[data-team]').textContent).toContain('Create a team of 3 Pokémon');
    expect(find('[data-accept-challenge]').disabled).toBe(true);
  });
});
