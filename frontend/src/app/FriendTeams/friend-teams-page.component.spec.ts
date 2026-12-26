import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { loadHeldItems } from '../catalog/held-items';
import { loadWholeCatalog } from '../testing/catalog';
import { FriendTeam } from '../models/friend-team.model';
import { FRIEND_TEAMS_URL } from '../services/friend-team.service';
import { ToastService } from '../shared/Toast/toast.service';
import { FriendBattleStore } from '../store/friend-battle.store';
import { FIRE_TEAM, flushSpecies, flushTeams, GRASS_TEAM } from '../testing/friend-teams';
import { snapshotHtml } from '../testing/html';
import { settle } from '../testing/inventory';
import { ASH_SESSION, storeSession } from '../testing/session';
import { FriendTeamsPageComponent } from './friend-teams-page.component';

describe('FriendTeamsPageComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup(teams: FriendTeam[] | null, loggedIn = true) {
    storeSession(loggedIn ? ASH_SESSION : null);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    await Promise.all([loadWholeCatalog(), loadHeldItems()]);
    const fixture = TestBed.createComponent(FriendTeamsPageComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    const stable = async () => {
      await settle();
      await fixture.whenStable();
    };
    flushSpecies(http);
    if (teams) {
      flushTeams(http, teams);
      await stable();
    }
    const element = fixture.nativeElement as HTMLElement;
    const find = (selector: string) => element.querySelector<HTMLElement>(selector);
    const names = () => [...element.querySelectorAll('[data-name]')].map((n) => n.textContent);
    const click = async (selector: string) => {
      find(selector)!.click();
      await fixture.whenStable();
    };
    return { http, element, find, names, click, stable };
  }

  it('asks a visitor to log in', async () => {
    const { http, find } = await setup(null, false);
    expect(find('[data-guest]')!.textContent).toContain('Log in to save teams');
    expect(find('[data-new-team]')).toBeNull();
    http.expectNone(FRIEND_TEAMS_URL);
  });

  it('goes back to the start, or to the challenge that waits for its team', async () => {
    const { click } = await setup([FIRE_TEAM]);
    const go = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    await click('[data-testid="back"]');
    expect(go).toHaveBeenLastCalledWith('/');
    const battles = TestBed.inject(FriendBattleStore);
    battles.startChallenge(2);
    vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/box?box=2');
    battles.editTeams();
    await click('[data-testid="back"]');
    expect(go).toHaveBeenLastCalledWith('/box?box=2');
  });

  it('shows each team with its name and the places left', async () => {
    const { element, find, names } = await setup([FIRE_TEAM, GRASS_TEAM]);

    expect(names()).toEqual(['Fire team', 'Grass team']);
    expect(find('[data-count]')!.textContent).toBe('2 / 8');
    expect(element.querySelectorAll('[data-new-team]')).toHaveLength(6);
    expect(find('[data-team="2"] [data-edit]')!.getAttribute('href')).toBe('/friends/teams/2');
    // Only Charizard holds something
    expect(find('[data-team="1"] [data-item="life-orb"]')).not.toBeNull();
    expect(element.querySelectorAll('[data-item]')).toHaveLength(2);
    expect(find('[data-team="1"] img')!.getAttribute('alt')).toBe('Charizard with Life Orb');
    expect(snapshotHtml(element.querySelector('main')!)).toMatchSnapshot();
  });

  it('has eight places without teams, and none with eight', async () => {
    const { element } = await setup([]);
    expect(element.querySelectorAll('[data-new-team]')).toHaveLength(8);
    TestBed.resetTestingModule();

    const full = await setup(
      Array.from({ length: 8 }, (_, index) => ({ ...FIRE_TEAM, id: index })),
    );
    expect(full.element.querySelectorAll('[data-new-team]')).toHaveLength(0);
    expect(full.names().at(-1)).toBe('Fire team 8');
  });

  it('deletes a team only after confirming it', async () => {
    const { http, find, names, click, stable } = await setup([FIRE_TEAM, GRASS_TEAM]);

    await click('[data-team="1"] [data-delete]');
    const dialog = () => find('app-confirm-dialog');
    expect(dialog()!.textContent).toContain('Delete the Fire team?');
    await click('app-confirm-dialog [data-close-x]');
    expect(dialog()).toBeNull();
    http.expectNone(`${FRIEND_TEAMS_URL}/1`);

    await click('[data-team="1"] [data-delete]');
    await click('app-confirm-dialog [data-confirm]');
    const request = http.expectOne(`${FRIEND_TEAMS_URL}/1`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
    await stable();
    expect(names()).toEqual(['Grass team']);
  });

  it('keeps the team when it could not be deleted, and says so', async () => {
    const { http, names, click, stable } = await setup([FIRE_TEAM]);

    await click('[data-delete]');
    await click('app-confirm-dialog [data-confirm]');
    http
      .expectOne(`${FRIEND_TEAMS_URL}/1`)
      .flush(null, { status: 500, statusText: 'Server Error' });
    await stable();
    expect(names()).toEqual(['Fire team']);
    expect(TestBed.inject(ToastService).toasts()[0]).toMatchObject({
      ok: false,
      message: 'The team could not be deleted. Please try again.',
    });
  });

  it('tries again when the teams could not be loaded', async () => {
    const { http, find, names, click, stable } = await setup(null);
    expect(find('[role="status"]')!.textContent!.trim()).toBe('Loading your teams…');
    http.expectOne(FRIEND_TEAMS_URL).flush(null, { status: 500, statusText: 'Server Error' });
    await stable();
    expect(find('[data-failed]')).not.toBeNull();

    await click('[data-retry]');
    flushTeams(http, [FIRE_TEAM]);
    await stable();
    expect(names()).toEqual(['Fire team']);
  });
});
