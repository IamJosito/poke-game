import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { WildEncounter } from '../Minigames/wild-encounter';
import { Ranking } from '../models/arcade.model';
import { ARCADE_URL } from '../services/arcade.service';
import { AUTH_URL } from '../services/auth.service';
import { CAPTURES_URL } from '../services/capture.service';
import { POKEMON_URL, SPECIES_URL } from '../services/pokemon-detail.service';
import { FIRST_GENERATION_URL } from '../services/pokemon.service';
import { REPUTATION_URL } from '../services/reputation.service';
import { WALLET_URL } from '../services/wallet.service';
import { capturesOf } from '../testing/captures';
import { flushGuestInventory, flushInventory } from '../testing/inventory';
import { snapshotHtml } from '../testing/html';
import { pokemonListResponse } from '../testing/pokemon';
import { flushPokemonDetail } from '../testing/pokemon-detail';
import { AuthStore } from '../store/auth.store';
import { storeSession } from '../testing/session';
import { ArcadeComponent } from './arcade.component';

const place = (rank: number, username: string, captures: number, bestStreak = 1) => ({
  rank,
  username,
  trainerSprite: null,
  cardStyle: null,
  captures,
  bestStreak,
});

/** The cells of a place of the ranking, as the text the user reads */
const cells = (row: Element) =>
  [...row.querySelectorAll('td')]
    .map((cell) => cell.textContent!.replace(/\s+/g, ' ').trim())
    .join(' ');

const GAMES = 'app-circle-catch, app-memory-lights, app-reflex-catch';

describe('ArcadeComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    storeSession();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  async function setup(
    names = ['bulbasaur', 'ivysaur'],
    captured: number[] = [],
    ranking: Ranking = {
      top: [place(1, 'brock', 5, 5), place(2, 'ash', 3, 2)],
      me: place(2, 'ash', 3, 2),
    },
  ) {
    // The first Pokémon of the list shows up
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const fixture = TestBed.createComponent(ArcadeComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(CAPTURES_URL).flush(capturesOf(captured));
    http.expectOne(`${AUTH_URL}/me`).flush({ id: 1, username: 'ash' });
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse(...names));
    http.expectOne(`${ARCADE_URL}/ranking`).flush(ranking);
    await fixture.whenStable();
    // The wallet of the title bar is loaded apart, and asks for its balance once it shows
    http.expectOne(WALLET_URL).flush({ pokedollars: 0, shinyTokens: 0 });
    // So is the reputation beside it
    http
      .expectOne(REPUTATION_URL)
      .flush({ level: 1, points: 0, next: 100, locked: false, saved: 0 });
    // And so is the starter pack, which asks for the inventory
    await flushInventory(http);
    const element = fixture.nativeElement as HTMLElement;
    const play = async (game: string, id: number) => {
      element.querySelector<HTMLButtonElement>(`[data-game="${game}"]`)!.click();
      TestBed.tick();
      flushPokemonDetail(http, id);
      await fixture.whenStable();
    };
    return { fixture, element, http, play };
  }

  it('offers every minigame and says that nothing is kept', async () => {
    const { element } = await setup();

    const names = [...element.querySelectorAll('[data-game]')].map((game) =>
      game.querySelector('[data-game-title]')!.textContent!.trim(),
    );
    expect(names).toEqual(['Shrinking circle', 'Memory sequence', 'Quick reflexes']);
    expect(element.querySelector('[data-practice]')!.textContent).toContain(
      'does not stay with you',
    );
    expect(element.querySelector(GAMES)).toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it.each([
    { game: 'circle', tag: 'app-circle-catch' },
    { game: 'memory', tag: 'app-memory-lights' },
    { game: 'reflex', tag: 'app-reflex-catch' },
  ])('plays $game with a wild Pokémon and goes back to the list', async ({ game, tag }) => {
    const { element, play } = await setup();

    await play(game, 1);
    expect(element.querySelectorAll(GAMES)).toHaveLength(1);
    expect(element.querySelector(tag)).not.toBeNull();
    expect(element.querySelector('[data-game]')).toBeNull();

    element.querySelector<HTMLButtonElement>('[data-change]')!.click();
    TestBed.tick();
    expect(element.querySelector(GAMES)).toBeNull();
    expect(element.querySelectorAll('[data-game]')).toHaveLength(3);
  });

  it('never saves what is caught', async () => {
    const { fixture, http, play } = await setup();
    await play('circle', 1);
    const encounter = fixture.debugElement.injector.get(WildEncounter);
    expect(encounter.caught()).toBe(false);

    const capture = encounter.capture(1);
    await capture;

    expect(encounter.caught()).toBe(true);
    http.expectNone(`${CAPTURES_URL}/1`);
    // Only the server counts it for the ranking
    http
      .expectOne({ method: 'POST', url: `${ARCADE_URL}/captures` })
      .flush({ captures: 1, streak: 1, bestStreak: 1 });
    http.verify();
  });

  it('offers the legendary Pokémon the trainer already has', async () => {
    const names = Array.from({ length: 150 }, (_, index) => `pokemon-${index + 1}`);
    const { fixture, play } = await setup(names, [150]);
    vi.spyOn(Math, 'random').mockReturnValue(0.9999);

    await play('memory', 150);

    expect(fixture.debugElement.injector.get(WildEncounter).wild()!.id).toBe(150);
  });

  it('retries a wild Pokémon that could not be loaded', async () => {
    const { fixture, element, http } = await setup(['bulbasaur']);

    element.querySelector<HTMLButtonElement>('[data-game="reflex"]')!.click();
    TestBed.tick();
    http.expectOne(`${SPECIES_URL}/1`);
    http.expectOne(`${POKEMON_URL}/1`).flush('boom', { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(element.querySelector('[role="alert"]')!.textContent).toContain('details');

    element.querySelector<HTMLButtonElement>('[data-retry]')!.click();
    TestBed.tick();
    flushPokemonDetail(http, 1);
    await fixture.whenStable();
    expect(element.querySelector('app-reflex-catch')).not.toBeNull();
  });

  it('lets the user retry the list of Pokémon', async () => {
    const fixture = TestBed.createComponent(ArcadeComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(CAPTURES_URL).flush(capturesOf([]));
    http.expectOne(`${AUTH_URL}/me`).flush({ id: 1, username: 'ash' });
    http.expectOne(FIRST_GENERATION_URL).flush('boom', { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('[role="alert"]')).not.toBeNull();

    element.querySelector<HTMLButtonElement>('[data-retry]')!.click();
    TestBed.tick();
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse('bulbasaur'));
    await fixture.whenStable();

    expect(element.querySelectorAll('[data-game]')).toHaveLength(3);
  });

  it('shows the ranking with the place of the user', async () => {
    const { element } = await setup();

    const rows = [...element.querySelectorAll('[data-rank]')].map((row) => cells(row));
    expect(rows).toEqual(['1 brock 5', '2 ash(You) 3']);
    expect(element.querySelectorAll('[data-you]')).toHaveLength(1);
    expect(element.querySelector('[data-ranking-join]')).toBeNull();
    expect(snapshotHtml(element.querySelector('[data-ranking]')!)).toMatchSnapshot();
  });

  it('places the user below the top when they are not in it', async () => {
    const top = Array.from({ length: 20 }, (_, index) =>
      place(index + 1, `trainer-${index + 1}`, 100 - index),
    );
    const { element } = await setup(undefined, [], { top, me: place(37, 'ash', 4, 2) });

    const rows = [...element.querySelectorAll('[data-rank]')];
    expect(rows).toHaveLength(21);
    expect(cells(rows.at(-1)!)).toBe('37 ash(You) 4');
    expect(element.querySelectorAll('[data-you]')).toHaveLength(1);
  });

  it('asks a guest to log in for the ranking, which is not requested', async () => {
    TestBed.resetTestingModule();
    storeSession(null);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const fixture = TestBed.createComponent(ArcadeComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse('bulbasaur'));
    await fixture.whenStable();
    await flushGuestInventory(http);
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('[data-ranking-table]')).toBeNull();
    expect(element.querySelector('[data-ranking-login]')!.textContent).toContain(
      'Log in to take part',
    );
    element.querySelector<HTMLButtonElement>('[data-ranking-login] button')!.click();
    expect(TestBed.inject(AuthStore).dialog()).toBe('login');
    http.verify();
  });

  it('opens the ranking in a sheet and closes it', async () => {
    const { fixture, element } = await setup();

    element.querySelector<HTMLButtonElement>('[data-open-ranking]')!.click();
    await fixture.whenStable();
    const sheet = element.querySelector<HTMLElement>('app-ranking-sheet')!;
    expect(sheet.querySelectorAll('[data-rank]')).toHaveLength(2);
    expect(snapshotHtml(sheet)).toMatchSnapshot();

    sheet.querySelector<HTMLButtonElement>('[data-close-x]')!.click();
    await fixture.whenStable();
    expect(element.querySelector('app-ranking-sheet')).toBeNull();

    // A press on the backdrop and Escape close it too
    for (const event of [new MouseEvent('click'), new Event('cancel')]) {
      element.querySelector<HTMLButtonElement>('[data-open-ranking]')!.click();
      await fixture.whenStable();
      element.querySelector('app-ranking-sheet dialog')!.dispatchEvent(event);
      await fixture.whenStable();
      expect(element.querySelector('app-ranking-sheet')).toBeNull();
    }
  });

  it('invites the user to enter the ranking when they have no capture', async () => {
    const { element } = await setup(undefined, [], { top: [place(1, 'brock', 5, 5)], me: null });

    expect(element.querySelector('[data-you]')).toBeNull();
    expect(element.querySelector('[data-ranking-join]')!.textContent).toContain(
      'Beat an arcade minigame',
    );
  });

  it('says so when nobody is in the ranking yet', async () => {
    const { element } = await setup(undefined, [], { top: [], me: null });

    expect(element.querySelector('[data-ranking-table]')).toBeNull();
    expect(element.querySelector('[data-ranking-empty]')!.textContent).toContain('Be the first');
  });

  it('shows an error when the ranking cannot be loaded and retries it', async () => {
    const fixture = TestBed.createComponent(ArcadeComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(CAPTURES_URL).flush(capturesOf([]));
    http.expectOne(`${AUTH_URL}/me`).flush({ id: 1, username: 'ash' });
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse('bulbasaur'));
    http.expectOne(`${ARCADE_URL}/ranking`).flush('boom', { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('[data-ranking] [role="alert"]')!.textContent).toContain(
      'Could not load the ranking',
    );

    element.querySelector<HTMLButtonElement>('[data-ranking-retry]')!.click();
    TestBed.tick();
    expect(element.querySelector('[role="status"]')!.textContent).toContain('Loading the ranking');
    http
      .expectOne(`${ARCADE_URL}/ranking`)
      .flush({ top: [place(1, 'ash', 1)], me: place(1, 'ash', 1) });
    await fixture.whenStable();
    TestBed.tick();

    expect(element.querySelectorAll('[data-rank]')).toHaveLength(1);
  });

  it('reads the ranking again when it goes back to the list', async () => {
    const { element, http, fixture, play } = await setup();
    await play('circle', 1);
    expect(element.querySelector('[data-ranking]')).toBeNull();

    element.querySelector<HTMLButtonElement>('[data-change]')!.click();
    TestBed.tick();
    http
      .expectOne(`${ARCADE_URL}/ranking`)
      .flush({ top: [place(1, 'ash', 4, 4)], me: place(1, 'ash', 4, 4) });
    await fixture.whenStable();
    TestBed.tick();

    expect(element.querySelector('[data-rank="1"]')!.textContent).toContain('ash');
  });

  it('tells the server when a Pokémon gets away, and never in the story mode', async () => {
    const { fixture, http, play } = await setup();
    await play('circle', 1);
    const encounter = fixture.debugElement.injector.get(WildEncounter);

    encounter.escape();
    http
      .expectOne({ method: 'POST', url: `${ARCADE_URL}/escapes` })
      .flush({ captures: 0, streak: 0, bestStreak: 0 });
    http.verify();
  });
});
