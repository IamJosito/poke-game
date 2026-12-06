import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { WildEncounter } from '../Minigames/wild-encounter';
import { AUTH_URL } from '../services/auth.service';
import { CAPTURES_URL } from '../services/capture.service';
import { POKEMON_URL, SPECIES_URL } from '../services/pokemon-detail.service';
import { FIRST_GENERATION_URL } from '../services/pokemon.service';
import { capturesOf } from '../testing/captures';
import { snapshotHtml } from '../testing/html';
import { pokemonListResponse } from '../testing/pokemon';
import { flushPokemonDetail } from '../testing/pokemon-detail';
import { storeSession } from '../testing/session';
import { ArcadeComponent } from './arcade.component';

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

  async function setup(names = ['bulbasaur', 'ivysaur'], captured: number[] = []) {
    // The first Pokémon of the list shows up
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const fixture = TestBed.createComponent(ArcadeComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(CAPTURES_URL).flush(capturesOf(captured));
    http.expectOne(`${AUTH_URL}/me`).flush({ id: 1, username: 'ash' });
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse(...names));
    await fixture.whenStable();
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
      game.querySelector('span')!.textContent!.trim(),
    );
    expect(names).toEqual(['Shrinking circle', 'Memory sequence', 'Quick reflexes']);
    expect(element.querySelector('[data-practice]')!.textContent).toContain('not added');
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

    await encounter.capture(1);

    expect(encounter.caught()).toBe(true);
    http.expectNone(`${CAPTURES_URL}/1`);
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

    element.querySelector<HTMLButtonElement>('p-button button')!.click();
    TestBed.tick();
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse('bulbasaur'));
    await fixture.whenStable();

    expect(element.querySelectorAll('[data-game]')).toHaveLength(3);
  });
});
