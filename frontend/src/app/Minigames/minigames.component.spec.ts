import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AUTH_URL } from '../services/auth.service';
import { BATTLES_URL } from '../services/battle.service';
import { BattleRare } from '../models/battle.model';
import { CAPTURES_URL, COPIES_URL } from '../services/capture.service';
import { POKEMON_URL, SPECIES_URL } from '../services/pokemon-detail.service';
import { FIRST_GENERATION_URL } from '../services/pokemon.service';
import { CaptureStore } from '../store/capture.store';
import { snapshotHtml } from '../testing/html';
import { pokemonListResponse } from '../testing/pokemon';
import { flushPokemonDetail } from '../testing/pokemon-detail';
import { storeSession } from '../testing/session';
import { logOutFromSidebar } from '../testing/sidebar';
import { MinigamesComponent } from './minigames.component';
import { captureResultOf, capturesOf, copyOf, flushEncounter } from '../testing/captures';
import { flushInventory } from '../testing/inventory';

const GAMES = 'app-circle-catch, app-memory-lights, app-reflex-catch';

describe('MinigamesComponent', () => {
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

  function setup(captured: number[] = [], team = true, choice?: BattleRare['choice']) {
    const fixture = TestBed.createComponent(MinigamesComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(CAPTURES_URL).flush(capturesOf(captured));
    http.expectOne(`${AUTH_URL}/me`).flush({ id: 1, username: 'ash' });
    http
      .expectOne(COPIES_URL)
      .flush({ copies: team ? [copyOf({ teamSlot: 0 })] : [], boxSize: 30, boxes: 40 });
    http.expectOne(`${BATTLES_URL}/rare`).flush({ progress: { wins: 0, of: 10 }, choice });
    const element = fixture.nativeElement as HTMLElement;
    return { fixture, element, http };
  }

  it('leads to the story battle, which needs a team', async () => {
    const { fixture, element, http } = setup();
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse('bulbasaur'));
    await fixture.whenStable();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    element.querySelector<HTMLButtonElement>('[data-battle-story]')!.click();
    expect(navigate).toHaveBeenCalledWith(['/battle'], { queryParams: { mode: 'story' } });
    expect(snapshotHtml(element.querySelector('app-battle-entry')!)).toMatchSnapshot();
  });

  it('offers the rare item pending to choose, until it is', async () => {
    const choice = { options: [], money: 10000 };
    const { element, fixture, http } = setup([], true, choice);
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse('bulbasaur'));
    await fixture.whenStable();
    element.querySelector<HTMLButtonElement>('[data-rare-pending]')!.click();
    await fixture.whenStable();
    expect(element.querySelector('[data-rare-money]')!.textContent).toContain('+₽10,000');

    element.querySelector<HTMLButtonElement>('[data-choose]')!.click();
    http.expectOne(`${BATTLES_URL}/rare/choice`).flush({
      itemId: null,
      money: 10000,
      rare: { progress: { wins: 2, of: 10 } },
      wallet: { pokedollars: 10000, shinyTokens: 0 },
    });
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    expect(element.querySelector('[data-rare-pending]')).toBeNull();
    expect(element.querySelector('app-battle-rares')).toBeNull();
  });

  it('disables the story battle without a team', async () => {
    const { fixture, element, http } = setup([], false);
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse('bulbasaur'));
    await fixture.whenStable();
    expect(element.querySelector<HTMLButtonElement>('[data-battle-story]')!.disabled).toBe(true);
    expect(element.querySelector('[data-battle-hint]')).not.toBeNull();
  });

  it('opens in the tall grass', async () => {
    const { fixture, element, http } = setup();
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse('bulbasaur'));
    await fixture.whenStable();

    expect(element.querySelector('[data-tall-grass]')).not.toBeNull();
    expect(element.querySelector(GAMES)).toBeNull();
    expect(element.querySelector('[data-coming], [data-news]')).toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('warns that the Boxes are full with what the capture paid, and leads to the Box', async () => {
    const { fixture, element, http } = setup();
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse('bulbasaur'));
    await fixture.whenStable();
    const catchOne = async () => {
      const catching = TestBed.inject(CaptureStore).capture('encounter-1', 1);
      http.expectOne(`${CAPTURES_URL}/encounter/encounter-1`).flush(
        captureResultOf({
          saved: false,
          copy: null,
          quantity: 0,
          earned: { pokedollars: 1200, shinyTokens: 1, firstCaptureBonus: 0 },
        }),
      );
      await catching;
      TestBed.tick();
    };

    await catchOne();
    expect(snapshotHtml(element.querySelector('app-full-boxes')!)).toMatchSnapshot();
    element.querySelector<HTMLButtonElement>('[data-testid="keep-playing"]')!.click();
    TestBed.tick();
    expect(element.querySelector('app-full-boxes')).toBeNull();

    await catchOne();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    element.querySelector<HTMLButtonElement>('[data-testid="to-box"]')!.click();
    TestBed.tick();
    // The Box is a page of its own
    expect(navigate).toHaveBeenCalledWith('/box');
    expect(element.querySelector('app-full-boxes')).toBeNull();
  });

  it('always brings the capture minigame, whatever the draw says', async () => {
    const { fixture, element, http } = setup();
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse('bulbasaur', 'ivysaur'));
    await fixture.whenStable();
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const meet = async (selector: string, id: number) => {
      element.querySelector<HTMLButtonElement>(selector)!.click();
      TestBed.tick();
      await flushEncounter(http, { pokemonId: id });
      flushPokemonDetail(http, id);
      await fixture.whenStable();
    };
    await meet('[data-search]', 2);
    expect(element.querySelector('[data-tall-grass]')).toBeNull();

    random.mockReturnValue(0);
    await meet('[data-another]', 1);

    expect(element.querySelectorAll(GAMES)).toHaveLength(1);
    expect(element.querySelector('app-circle-catch')).not.toBeNull();
  });

  it('brings more Pokémon of the type of the berry working, and shows its countdown', async () => {
    const { fixture, element, http } = setup();
    http
      .expectOne(FIRST_GENERATION_URL)
      .flush(pokemonListResponse('bulbasaur', 'ivysaur', 'venusaur', 'charmander'));
    await flushInventory(http, {
      activeBerry: { id: 'occa-berry', endsAt: '2026-12-07T10:03:00Z', secondsLeft: 95 },
    });
    await fixture.whenStable();
    expect(element.querySelector('[data-active-berry] [data-berry-time]')!.textContent).toBe(
      '1:35',
    );

    // The server weighs the berry working when it makes the encounter
    element.querySelector<HTMLButtonElement>('[data-search]')!.click();
    TestBed.tick();
    await flushEncounter(http, { pokemonId: 4, types: ['fire'] });

    flushPokemonDetail(http, 4);
  });

  it('retries a wild pokemon that could not be loaded', async () => {
    const { fixture, element, http } = setup();
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse('bulbasaur'));
    await fixture.whenStable();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const search = () => element.querySelector<HTMLButtonElement>('[data-search]')!;

    search().click();
    TestBed.tick();
    expect(search().disabled).toBe(true);
    await flushEncounter(http, { pokemonId: 1 });
    TestBed.tick();
    http.expectOne(`${SPECIES_URL}/1`);
    http.expectOne(`${POKEMON_URL}/1`).flush('boom', { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(element.querySelector('[role="alert"]')!.textContent).toContain('details');

    element.querySelector<HTMLButtonElement>('[data-retry]')!.click();
    TestBed.tick();
    flushPokemonDetail(http, 1);
    await fixture.whenStable();
    expect(element.querySelector('app-circle-catch')).not.toBeNull();
  });

  it('does not bring a legendary Pokémon the trainer already has', async () => {
    const { fixture, element, http } = setup([144, 145, 146, 150]);
    const names = Array.from({ length: 150 }, (_, index) => `pokemon-${index + 1}`);
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse(...names));
    await fixture.whenStable();
    vi.spyOn(Math, 'random').mockReturnValue(0.9999);

    element.querySelector<HTMLButtonElement>('[data-search]')!.click();
    TestBed.tick();
    await flushEncounter(http, { pokemonId: 149 });
    flushPokemonDetail(http, 149);
    await fixture.whenStable();

    expect(element.querySelector('app-circle-catch')).not.toBeNull();
  });

  it('still looks for Pokémon the trainer already has, as copies can pile up', async () => {
    const { fixture, element, http } = setup([1]);
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse('bulbasaur'));
    await fixture.whenStable();

    expect(element.textContent).not.toContain('caught them all');
    element.querySelector<HTMLButtonElement>('[data-search]')!.click();
    TestBed.tick();
    await flushEncounter(http, { pokemonId: 1 });
    flushPokemonDetail(http, 1);
    await fixture.whenStable();
    expect(element.querySelector('app-circle-catch')).not.toBeNull();
  });

  it('lets the user retry failed requests, and log out', async () => {
    const { fixture, element, http } = setup();
    const retry = () => {
      element.querySelector<HTMLButtonElement>('[data-tall-grass] [data-retry]')!.click();
      TestBed.tick();
    };

    http.expectOne(FIRST_GENERATION_URL).flush('boom', { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    retry();
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse('bulbasaur'));

    TestBed.inject(CaptureStore).reload();
    TestBed.tick();
    http.expectOne(COPIES_URL).flush({ copies: [], boxSize: 30, boxes: 40 });
    http.expectOne(CAPTURES_URL).flush('boom', { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('captures');
    retry();
    http.expectOne(CAPTURES_URL).flush(capturesOf([]));

    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    logOutFromSidebar(element);
    http.expectOne(`${AUTH_URL}/logout`).flush(null, { status: 204, statusText: 'No Content' });
  });
});
