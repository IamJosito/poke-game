import { accessNavigation } from '../testing/access';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { WildEncounter } from '../Minigames/wild-encounter';
import { Ranking } from '../models/arcade.model';
import { ARCADE_URL } from '../services/arcade.service';
import { AUTH_URL } from '../services/auth.service';
import { CAPTURES_URL, COPIES_URL } from '../services/capture.service';
import { POKEMON_URL, SPECIES_URL } from '../services/pokemon-detail.service';
import { FIRST_GENERATION_URL } from '../services/pokemon.service';
import { REPUTATION_URL, REWARDS_URL } from '../services/reputation.service';
import { WALLET_URL } from '../services/wallet.service';
import { capturesOf, copyOf } from '../testing/captures';
import { flushEffects } from '../testing/effects';
import { flushGuestInventory, flushInventory } from '../testing/inventory';
import { snapshotHtml } from '../testing/html';
import { pokemonListResponse } from '../testing/pokemon';
import { rewardList } from '../testing/reputation';
import { flushPokemonDetail } from '../testing/pokemon-detail';
import { SoundService } from '../sound/sound.service';
import { AuthStore } from '../store/auth.store';
import { storeSession } from '../testing/session';
import { ArcadeComponent } from './arcade.component';
import { CONFETTI } from '../shared/Feedback/effects-tokens';
import { FADE_OUT_MS } from './Ranking/arcade-ranking';

const place = (position: number, username: string, bestStreak: number) => ({
  position,
  username,
  trainerSprite: null,
  cardStyle: null,
  bestStreak,
});

const rankingUrl = (game = 'circle') => `${ARCADE_URL}/ranking?game=${game}`;

const standing = (nextReward: number, personalBest: number, newRecord = false) => ({
  score: { captures: 0, streak: 0, bestStreak: 0 },
  nextReward,
  personalBest,
  newRecord,
});

const paid = (total: number) => ({
  earned: { pokedollars: 50, shinyTokens: 0, firstCaptureBonus: 0, arcade: true },
  wallet: { pokedollars: total, shinyTokens: 0 },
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
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: CONFETTI, useValue: { fire: vi.fn(), clear: vi.fn(), textShape: vi.fn() } },
      ],
    });
  });

  async function setup(
    names = ['bulbasaur', 'ivysaur'],
    captured: number[] = [],
    ranking: Ranking = {
      entries: [place(1, 'brock', 5), place(2, 'ash', 3)],
      me: place(2, 'ash', 3),
    },
    team = true,
  ) {
    // The first Pokémon of the list shows up
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const fixture = TestBed.createComponent(ArcadeComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(CAPTURES_URL).flush(capturesOf(captured));
    http.expectOne(`${AUTH_URL}/me`).flush({ id: 1, username: 'ash' });
    http
      .expectOne(COPIES_URL)
      .flush({ copies: team ? [copyOf({ teamSlot: 0 })] : [], boxSize: 30, boxes: 40 });
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse(...names));
    http.expectOne(rankingUrl()).flush(ranking);
    await fixture.whenStable();
    // The wallet of the title bar is loaded apart, and asks for its balance once it shows
    http.expectOne(WALLET_URL).flush({ pokedollars: 0, shinyTokens: 0 });
    // So is the reputation beside it
    http.expectOne(REPUTATION_URL).flush({ level: 1, points: 0, next: 100 });
    // And so is the starter pack, which asks for the inventory
    await flushInventory(http);
    // With the reputation known, what is left to claim is asked for
    http.expectOne(REWARDS_URL).flush(rewardList({ pending: 0 }));
    const element = fixture.nativeElement as HTMLElement;
    const play = async (game: string, id: number) => {
      element.querySelector<HTMLButtonElement>(`[data-game="${game}"]`)!.click();
      TestBed.tick();
      http.expectOne(`${ARCADE_URL}/games`).flush(standing(50, 4));
      flushPokemonDetail(http, id);
      await fixture.whenStable();
    };
    return { fixture, element, http, play };
  }

  it('goes to the battle of the arcade, which needs a team', async () => {
    const { fixture, element } = await setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    element.querySelector<HTMLButtonElement>('[data-game="battle"]')!.click();
    expect(navigate).toHaveBeenCalledWith(['/battle'], { queryParams: { mode: 'arcade' } });
    expect(element.querySelector('[data-battle-hint]')).toBeNull();
    fixture.destroy();
  });

  it('disables the battle without a Pokémon in the team', async () => {
    const { element } = await setup(undefined, [], undefined, false);
    expect(element.querySelector<HTMLButtonElement>('[data-game="battle"]')!.disabled).toBe(true);
    expect(element.querySelector('[data-battle-hint]')!.textContent).toContain('team');
  });

  it('offers every minigame and says that nothing is kept', async () => {
    const { element } = await setup();

    const names = [...element.querySelectorAll('[data-game]')].map((game) =>
      game.querySelector('[data-game-title]')!.textContent!.trim(),
    );
    expect(names).toEqual([
      'Shrinking circle',
      'Memory sequence',
      'Quick reflexes',
      'Pokémon Battle',
    ]);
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
    const { element, http, play } = await setup();

    await play(game, 1);
    expect(element.querySelectorAll(GAMES)).toHaveLength(1);
    expect(element.querySelector(tag)).not.toBeNull();
    expect(element.querySelector('[data-game]')).toBeNull();

    element.querySelector<HTMLButtonElement>('[data-change]')!.click();
    TestBed.tick();
    expect(element.querySelector(GAMES)).toBeNull();
    expect(element.querySelectorAll('[data-game]')).toHaveLength(4);
    http.expectOne(rankingUrl(game)).flush({ entries: [], me: null });
  });

  it('never saves what is caught', async () => {
    const { fixture, http, play } = await setup();
    await play('circle', 1);
    const encounter = fixture.debugElement.injector.get(WildEncounter);
    expect(encounter.caught()).toBe(false);

    const capture = encounter.capture(1);

    expect(encounter.caught()).toBe(true);
    http.expectNone(`${CAPTURES_URL}/1`);
    // Only the server counts it for the ranking
    http
      .expectOne({ method: 'POST', url: `${ARCADE_URL}/captures` })
      .flush({ ...paid(50), ...standing(50, 4) });
    await capture;
    // The next one is asked for ahead of time, and nothing else
    http.match((request) => !request.url.startsWith(ARCADE_URL));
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
    http.expectOne(`${ARCADE_URL}/games`).flush(standing(50, 0));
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
    http.expectOne(COPIES_URL).flush({ copies: [], boxSize: 30, boxes: 40 });
    http.expectOne(FIRST_GENERATION_URL).flush('boom', { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('[role="alert"]')).not.toBeNull();

    element.querySelector<HTMLButtonElement>('[data-retry]')!.click();
    TestBed.tick();
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse('bulbasaur'));
    await fixture.whenStable();

    expect(element.querySelectorAll('[data-game]')).toHaveLength(4);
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
    const { element } = await setup(undefined, [], { entries: top, me: place(37, 'ash', 4) });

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
    const navigate = accessNavigation();
    element.querySelector<HTMLButtonElement>('[data-ranking-login] button')!.click();
    expect(navigate).toHaveBeenLastCalledWith('/login');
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
    const { element } = await setup(undefined, [], { entries: [place(1, 'brock', 5)], me: null });

    expect(element.querySelector('[data-you]')).toBeNull();
    expect(element.querySelector('[data-ranking-join]')!.textContent).toContain(
      'Beat an arcade minigame',
    );
  });

  it('says so when nobody is in the ranking yet', async () => {
    const { element } = await setup(undefined, [], { entries: [], me: null });

    expect(element.querySelector('[data-ranking-table]')).toBeNull();
    expect(element.querySelector('[data-ranking-empty]')!.textContent).toContain('Be the first');
  });

  it('shows an error when the ranking cannot be loaded and retries it', async () => {
    const fixture = TestBed.createComponent(ArcadeComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(CAPTURES_URL).flush(capturesOf([]));
    http.expectOne(`${AUTH_URL}/me`).flush({ id: 1, username: 'ash' });
    http.expectOne(COPIES_URL).flush({ copies: [], boxSize: 30, boxes: 40 });
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse('bulbasaur'));
    http.expectOne(rankingUrl()).flush('boom', { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('[data-ranking] [role="alert"]')!.textContent).toContain(
      'Could not load the ranking',
    );

    element.querySelector<HTMLButtonElement>('[data-ranking-retry]')!.click();
    TestBed.tick();
    expect(element.querySelector('[role="status"]')!.textContent).toContain('Loading the ranking');
    http.expectOne(rankingUrl()).flush({ entries: [place(1, 'ash', 1)], me: place(1, 'ash', 1) });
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
    http.expectOne(rankingUrl()).flush({ entries: [place(1, 'ash', 4)], me: place(1, 'ash', 4) });
    await fixture.whenStable();
    TestBed.tick();

    expect(element.querySelector('[data-rank="1"]')!.textContent).toContain('ash');
  });

  const pills = (element: HTMLElement) =>
    [...element.querySelectorAll('[data-pill]')].map((pill) => pill.textContent!.trim());

  it('shows the streak, the next payment and the record, up to the most of a game', async () => {
    const { fixture, element, http, play } = await setup();
    await play('memory', 1);
    expect(pills(element)).toEqual(['Streak ×0', 'Next: ₽50', 'Record 4']);
    const encounter = fixture.debugElement.injector.get(WildEncounter);

    void encounter.capture(1);
    http.expectOne(`${ARCADE_URL}/captures`).flush({
      ...paid(500),
      ...standing(0, 5, true),
      reputationGained: 0,
    });
    await fixture.whenStable();
    TestBed.tick();

    expect(pills(element)).toEqual(['Streak ×1', '₽0 (max)', 'Record 5']);
    expect(snapshotHtml(element.querySelector('[data-pills]')!)).toMatchSnapshot();
  });

  async function escape() {
    const context = await setup();
    await context.play('circle', 1);
    const { fixture, http } = context;
    const encounter = fixture.debugElement.injector.get(WildEncounter);
    encounter.escape();
    http.expectOne({ method: 'POST', url: `${ARCADE_URL}/escapes` }).flush({
      score: { captures: 9, streak: 0, bestStreak: 8 },
      wallet: { pokedollars: 300, shinyTokens: 0 },
      captures: 6,
      earned: 300,
      cap: 500,
      position: 9,
      personalBest: 8,
      newRecord: true,
    });
    await fixture.whenStable();
    // The summary waits for the Pokémon to leave, which a tap skips
    expect(context.element.querySelector('app-game-over-dialog')).toBeNull();
    context.element.querySelector<HTMLElement>('app-round-end')!.click();
    await fixture.whenStable();
    TestBed.tick();
    return { ...context, encounter };
  }

  it('sums the game up as the first Pokémon gets away, and closes to the list', async () => {
    const { fixture, element, http } = await escape();

    const dialog = element.querySelector('app-game-over-dialog')!;
    expect(snapshotHtml(dialog as HTMLElement)).toMatchSnapshot();

    dialog.querySelector<HTMLButtonElement>('[data-close-x]')!.click();
    TestBed.tick();
    http.expectOne(rankingUrl()).flush({ entries: [], me: null });
    await fixture.whenStable();

    expect(element.querySelector('app-game-over-dialog')).toBeNull();
    expect(element.querySelectorAll('[data-game]')).toHaveLength(4);
    await flushEffects(http);
    http.verify();
  });

  it('opens the ranking over the summary', async () => {
    const { fixture, element, http } = await escape();

    element.querySelector<HTMLButtonElement>('[data-see-ranking]')!.click();
    http.expectOne(rankingUrl()).flush({ entries: [place(1, 'ash', 8)], me: place(1, 'ash', 8) });
    await fixture.whenStable();
    TestBed.tick();

    const sheet = element.querySelector('app-ranking-sheet')!;
    expect(sheet.querySelector('[data-ranking-new-record]')).not.toBeNull();
    expect(element.querySelector('app-game-over-dialog')).not.toBeNull();
  });

  it('starts another game from zero', async () => {
    const { fixture, element, http, encounter } = await escape();

    element.querySelector<HTMLButtonElement>('[data-play-again]')!.click();
    TestBed.tick();
    http.expectOne(`${ARCADE_URL}/games`).flush(standing(50, 8));
    flushPokemonDetail(http, 2);
    await fixture.whenStable();
    TestBed.tick();

    expect(element.querySelector('app-game-over-dialog')).toBeNull();
    expect(encounter.wild()!.id).toBe(2);
    expect(pills(element)).toEqual(['Streak ×0', 'Next: ₽50', 'Record 8']);
  });

  it.each(['circle', 'memory', 'reflex'])(
    'heats the music of %s with the streak, and calms it on leaving',
    async (game) => {
      const intensity = vi.spyOn(TestBed.inject(SoundService), 'setIntensity');
      const { fixture, element, http, play } = await setup();
      await play(game, 1);
      const encounter = fixture.debugElement.injector.get(WildEncounter);

      for (let captures = 0; captures < 5; captures++) {
        void encounter.capture(1);
        TestBed.tick();
      }
      expect(intensity).toHaveBeenLastCalledWith(2);

      element.querySelector<HTMLButtonElement>('[data-change]')!.click();
      TestBed.tick();
      expect(intensity).toHaveBeenLastCalledWith(0);
      // The requests of the game go one after another, so only the first one is out
      http.expectOne(`${ARCADE_URL}/captures`);
    },
  );

  it('changes the ranking with the picked minigame', async () => {
    const { fixture, element, http } = await setup();
    const chip = (game: string) =>
      element.querySelector<HTMLButtonElement>(`[data-ranking-game="${game}"]`)!;

    chip('circle').click();
    chip('memory').click();
    TestBed.tick();
    expect(element.querySelector('[data-ranking-content]')!.classList).toContain('opacity-0');
    await new Promise((done) => setTimeout(done, FADE_OUT_MS + 20));
    http
      .expectOne(rankingUrl('memory'))
      .flush({ entries: [place(1, 'misty', 7)], me: place(4, 'ash', 2) });
    await fixture.whenStable();
    TestBed.tick();

    expect(chip('memory').getAttribute('aria-pressed')).toBe('true');
    expect(element.querySelector('[data-my-record]')!.textContent!.trim()).toBe(
      'Your record in Memory sequence: 2 · Place #4',
    );
    expect(element.querySelector('[data-rank="1"]')!.textContent).toContain('misty');
  });
});
