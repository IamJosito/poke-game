import { SPECIES_COUNT } from '../catalog/species';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { loadHeldItems } from '../catalog/held-items';
import { loadWholeCatalog } from '../testing/catalog';
import { FriendTeam } from '../models/friend-team.model';
import { FRIEND_TEAMS_URL } from '../services/friend-team.service';
import { canLeaveGuard } from '../shared/can-leave.guard';
import { ToastService } from '../shared/Toast/toast.service';
import { FIRE_TEAM, flushSpecies, flushTeams, GRASS_TEAM } from '../testing/friend-teams';
import { snapshotHtml } from '../testing/html';
import { settle } from '../testing/inventory';
import { ASH_SESSION, storeSession } from '../testing/session';
import { TeamEditorPageComponent } from './team-editor-page.component';

describe('TeamEditorPageComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup(teamId: string, teams: FriendTeam[] | null, loggedIn = true) {
    storeSession(loggedIn ? ASH_SESSION : null);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'friends/teams/:teamId',
            component: TeamEditorPageComponent,
            canDeactivate: [canLeaveGuard],
          },
          { path: '**', children: [] },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    await Promise.all([loadWholeCatalog(), loadHeldItems()]);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(`/friends/teams/${teamId}`);
    const http = TestBed.inject(HttpTestingController);
    const stable = async () => {
      await settle();
      await harness.fixture.whenStable();
    };
    flushSpecies(http);
    if (teams) {
      flushTeams(http, teams);
      await stable();
    }
    const element = harness.routeNativeElement!;
    const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
      element.querySelector<T>(selector);
    const text = (selector: string) => find(selector)?.textContent?.replace(/\s+/g, ' ').trim();
    const click = async (selector: string) => {
      find(selector)!.click();
      await stable();
    };
    const heading = () => text('[data-testid="screen-heading"]');
    const pick = async (species: number) => {
      await click(`[data-species="${species}"]`);
      await click('[data-pick]');
    };
    const canSave = () => !find<HTMLButtonElement>('[data-save]')!.disabled;
    const toasts = () =>
      TestBed.inject(ToastService)
        .toasts()
        .map(({ ok, message }) => [ok, message]);
    const router = TestBed.inject(Router);
    return {
      http,
      harness,
      element,
      find,
      text,
      click,
      heading,
      pick,
      canSave,
      toasts,
      router,
      stable,
    };
  }

  it('asks a visitor to log in', async () => {
    const { find } = await setup('new', null, false);
    expect(find('[data-guest]')).not.toBeNull();
    expect(find('[data-save]')).toBeNull();
  });

  it('starts empty, takes three different Pokémon and saves them with an address of its own', async () => {
    const { http, element, find, text, click, heading, pick, canSave, toasts, router, stable } =
      await setup('new', [FIRE_TEAM]);
    expect(heading()).toBe('New team · 0/3');
    expect(text('[data-none]')).toBe(`Choose one of the ${SPECIES_COUNT} Pokémon to start.`);
    expect(canSave()).toBe(false);
    expect(snapshotHtml(element.querySelector('main')!)).toMatchSnapshot();

    await click('[data-choose]');
    expect(text('[data-message]')).toContain(`Any of the ${SPECIES_COUNT} will do`);
    await pick(4);
    // There is a Fire team already
    expect(heading()).toBe('Fire team 2 · 1/3');
    expect(text('[data-stats] [data-name]')).toBe('Charmander');
    await click('[data-place="2"]');
    expect(find<HTMLButtonElement>('[data-species="4"]')!.disabled).toBe(true);
    await pick(7);
    expect(canSave()).toBe(false);
    await click('[data-place="1"]');
    await pick(9);
    expect(canSave()).toBe(true);

    await click('[data-save]');
    const request = http.expectOne(FRIEND_TEAMS_URL);
    expect(request.request.method).toBe('POST');
    const { pokemon } = request.request.body as FriendTeam;
    expect(pokemon.map(({ pokemonId }) => pokemonId)).toEqual([4, 9, 7]);
    expect(canSave()).toBe(false);
    request.flush({ id: 5, pokemon }, { status: 201, statusText: 'Created' });
    await stable();

    expect(toasts()).toEqual([[true, 'Team saved!']]);
    expect(router.url).toBe('/friends/teams/5');
    expect(heading()).toBe('Fire team 2 · 3/3');

    // From now on it changes that one
    await click('[data-shiny]');
    await click('[data-save]');
    http.expectOne({ method: 'PUT', url: `${FRIEND_TEAMS_URL}/5` }).flush({ id: 5, pokemon });
  });

  it('edits a saved team as in the training zone, with every move and no cost', async () => {
    const { http, element, find, text, click, heading, stable, toasts } = await setup('1', [
      FIRE_TEAM,
      GRASS_TEAM,
    ]);
    expect(heading()).toBe('Fire team · 3/3');
    expect(text('[data-points-left]')).toBe('4 of 66 left');
    expect(text('[data-stat="specialAttack"]')).toContain('177');
    expect(text('[data-stat="specialAttack"]')).not.toContain('Now');
    expect(snapshotHtml(element.querySelector('main')!)).toMatchSnapshot();

    await click('[data-max="hp"]');
    expect(text('[data-stat="hp"] [data-points]')).toBe('6 / 32');
    expect(text('[data-stat="hp"]')).toContain('159');
    expect(find('[data-new]')).toBeNull();
    await click('[data-slot="2"]');
    // Charizard learns it at level 62
    await click('[data-move="flare-blitz"]');
    await click('[data-shiny]');
    await click('[data-place="1"]');
    expect(text('[data-stats] [data-name]')).toBe('Bulbasaur');
    await click('[data-nature-button]');
    await click('[data-nature="bold"]');

    await click('[data-save]');
    const request = http.expectOne(`${FRIEND_TEAMS_URL}/1`);
    expect(request.request.method).toBe('PUT');
    const { pokemon } = request.request.body as FriendTeam;
    expect(pokemon).toEqual([
      {
        ...FIRE_TEAM.pokemon[0],
        points: [6, 0, 0, 32, 0, 28],
        moves: ['flamethrower', 'air-slash', 'flare-blitz', null],
        shiny: false,
      },
      { ...FIRE_TEAM.pokemon[1], nature: 'bold' },
      FIRE_TEAM.pokemon[2],
    ]);
    request.flush({ id: 1, pokemon });
    await stable();
    expect(toasts()).toEqual([[true, 'Team saved!']]);
    expect(text('[data-nature-button]')).toContain('Bold');
  });

  it('chooses, changes and takes off the item of each Pokémon', async () => {
    const { http, find, text, click } = await setup('1', [FIRE_TEAM]);
    expect(text('[data-item-card] [data-item-name]')).toBe('Life Orb');
    expect(text('[data-item-mobile]')).toBe('Held itemLife OrbChange');

    await click('[data-place="1"]');
    expect(text('[data-item-card] [data-item-name]')).toBe('No item');
    expect(find('[data-item-remove]')).toBeNull();
    await click('[data-item-choose]');
    // That of Charizard is taken
    expect(find<HTMLButtonElement>('[data-item="life-orb"]')!.disabled).toBe(true);
    await click('[data-item="leftovers"]');
    await click('app-team-item-picker [data-pick]');
    expect(find('app-team-item-picker')).toBeNull();
    expect(text('[data-item-card] [data-item-name]')).toBe('Leftovers');

    await click('[data-place="0"]');
    await click('[data-item-remove]');
    expect(text('[data-item-card] [data-item-name]')).toBe('No item');
    // Nobody holds it now
    await click('[data-place="2"]');
    await click('[data-item-mobile]');
    await click('[data-item="life-orb"]');
    await click('app-team-item-picker [data-cancel]');
    expect(text('[data-item-card] [data-item-name]')).toBe('No item');

    await click('[data-save]');
    const { pokemon } = http.expectOne(`${FRIEND_TEAMS_URL}/1`).request.body as FriendTeam;
    expect(pokemon.map(({ heldItem }) => heldItem)).toEqual([null, 'leftovers', null]);
  });

  it('changes who is on screen, and the name follows the first of the team', async () => {
    const { text, click, heading, pick, find } = await setup('1', [FIRE_TEAM, GRASS_TEAM]);

    await click('[data-choose]');
    expect(text('[data-message]')).toBe(
      `Takes the place of Charizard in the Fire team. Any of the ${SPECIES_COUNT} will do, even if you do not have it; none can be repeated.`,
    );
    expect(text('[data-species="6"] small')).toBe('Current');
    await click('[data-cancel]');
    expect(find('[data-species-picker]')).toBeNull();

    await click('[data-choose]');
    await pick(9);
    expect(heading()).toBe('Water team · 3/3');
    expect(text('[data-points-left]')).toBe('66 of 66 left');
  });

  it('asks before leaving with changes that are not saved', async () => {
    const { harness, find, click, router, stable, text } = await setup('1', [FIRE_TEAM]);
    await click('[data-shiny]');

    // Nothing is stable while the router waits for the answer
    const asked = () =>
      vi.waitFor(() => {
        harness.fixture.detectChanges();
        expect(find('app-confirm-dialog')).not.toBeNull();
      });
    const staying = router.navigateByUrl('/friends/teams');
    await asked();
    expect(text('app-confirm-dialog h2')).toContain('Leave without saving?');
    find('app-confirm-dialog [data-close-x]')!.click();
    await stable();
    expect(await staying).toBe(false);
    expect(find('app-confirm-dialog')).toBeNull();

    const leaving = router.navigateByUrl('/friends/teams');
    await asked();
    find('app-confirm-dialog [data-confirm]')!.click();
    expect(await leaving).toBe(true);
  });

  it.each([
    [409, { code: 'TEAM_LIMIT' }, 'You already have 8 saved teams.'],
    [404, null, 'That team no longer exists.'],
    [500, null, 'The team could not be saved. Please try again.'],
  ])('keeps what was written when the server answers %i', async (status, body, message) => {
    const { http, find, click, toasts, stable } = await setup('1', [FIRE_TEAM]);
    await click('[data-shiny]');
    await click('[data-save]');
    http.expectOne(`${FRIEND_TEAMS_URL}/1`).flush(body, { status, statusText: 'No' });
    await stable();

    expect(toasts()).toEqual([[false, message]]);
    expect(find('[data-shiny]')!.getAttribute('aria-checked')).toBe('false');
  });

  it('says when the team is not one of the player', async () => {
    const { find } = await setup('99', [FIRE_TEAM]);
    expect(find('[data-missing]')!.textContent).toContain('That team no longer exists.');
    expect(find('[data-missing] a')!.getAttribute('href')).toBe('/friends/teams');
  });

  it('tries again when the teams could not be loaded', async () => {
    const { http, find, click, heading, stable } = await setup('1', null);
    expect(find('[role="status"]')).not.toBeNull();
    http.expectOne(FRIEND_TEAMS_URL).flush(null, { status: 500, statusText: 'Server Error' });
    await stable();
    await click('[data-retry]');
    flushTeams(http, [FIRE_TEAM]);
    await stable();
    expect(heading()).toBe('Fire team · 3/3');
  });
});
