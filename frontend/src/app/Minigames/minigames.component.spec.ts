import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { CAPTURES_URL, COPIES_URL } from '../services/capture.service';
import { POKEMON_URL, SPECIES_URL } from '../services/pokemon-detail.service';
import { POKEMON_LIST_URL } from '../services/pokemon.service';
import { CaptureStore } from '../store/capture.store';
import { snapshotHtml } from '../testing/html';
import { pokemonListResponse } from '../testing/pokemon';
import { flushPokemonDetail } from '../testing/pokemon-detail';
import { storeSession } from '../testing/session';
import { settle } from '../testing/inventory';
import { MinigamesComponent } from './minigames.component';
import { captureResultOf, capturesOf, copyOf, flushEncounter } from '../testing/captures';
import { fakeImages } from '../testing/image';

const GAMES = 'app-circle-catch, app-memory-lights, app-reflex-catch';

describe('MinigamesComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    storeSession(null);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        fakeImages({ cached: true }).provider,
      ],
    });
  });

  function setup() {
    const fixture = TestBed.createComponent(MinigamesComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    const element = fixture.nativeElement as HTMLElement;
    return { fixture, element, http };
  }

  it('opens in the tall grass', async () => {
    const { fixture, element, http } = setup();
    http.expectOne(POKEMON_LIST_URL).flush(pokemonListResponse('bulbasaur'));
    await fixture.whenStable();

    expect(element.querySelector('[data-tall-grass]')).not.toBeNull();
    expect(element.querySelector(GAMES)).toBeNull();
    // The battles need an account, and they are entered from their own page
    expect(element.querySelector('a[href^="/battle?"]')).toBeNull();
    expect(element.querySelector('[data-testid="back"]')!.getAttribute('href')).toBe('/battles');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('always brings the capture minigame, whatever the draw says', async () => {
    const { fixture, element, http } = setup();
    http.expectOne(POKEMON_LIST_URL).flush(pokemonListResponse('bulbasaur', 'ivysaur'));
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

  it('retries a wild pokemon that could not be loaded', async () => {
    const { fixture, element, http } = setup();
    http.expectOne(POKEMON_LIST_URL).flush(pokemonListResponse('bulbasaur'));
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

  it('warns that the Boxes are full, and leads to the Box', async () => {
    const { fixture, element, http } = setup();
    http.expectOne(POKEMON_LIST_URL).flush(pokemonListResponse('bulbasaur'));
    await fixture.whenStable();
    const catchOne = async () => {
      const catching = TestBed.inject(CaptureStore).capture('encounter-1', 1);
      http
        .expectOne(`${CAPTURES_URL}/encounter/encounter-1`)
        .flush(captureResultOf({ saved: false, copy: null, quantity: 0 }));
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

  it('lets the visitor retry when the list of Pokémon fails', async () => {
    const { fixture, element, http } = setup();
    http.expectOne(POKEMON_LIST_URL).flush('boom', { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    element.querySelector<HTMLButtonElement>('[data-tall-grass] [data-retry]')!.click();
    TestBed.tick();
    http.expectOne(POKEMON_LIST_URL).flush(pokemonListResponse('bulbasaur'));
    await fixture.whenStable();
    expect(element.querySelector('[data-search]')).not.toBeNull();
  });

  it('lets an account finish the round of its first Pokémon, and then goes to the battles', async () => {
    storeSession();
    const { element, http } = setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const answerCopies = (copies: ReturnType<typeof copyOf>[]) =>
      http.expectOne(COPIES_URL).flush({ copies, boxSize: 30, boxes: 40 });
    TestBed.inject(CaptureStore).loadCopies();
    TestBed.tick();
    http.expectOne(POKEMON_LIST_URL).flush(pokemonListResponse('bulbasaur'));
    http.expectOne(CAPTURES_URL).flush(capturesOf([]));
    answerCopies([]);
    await settle();
    TestBed.tick();
    element.querySelector<HTMLButtonElement>('[data-search]')!.click();
    TestBed.tick();
    await flushEncounter(http, { pokemonId: 1 });
    flushPokemonDetail(http, 1);
    await settle();
    TestBed.tick();
    expect(element.querySelector('app-circle-catch')).not.toBeNull();

    const catching = TestBed.inject(CaptureStore).capture('encounter-1', 1);
    http.expectOne(`${CAPTURES_URL}/encounter/encounter-1`).flush(captureResultOf());
    await catching;
    TestBed.tick();
    answerCopies([copyOf()]);
    await settle();
    TestBed.tick();
    // The copy is there, but the round is still on screen
    expect(element.querySelector('app-circle-catch')).not.toBeNull();
    expect(navigate).not.toHaveBeenCalled();

    element.querySelector<HTMLButtonElement>('[data-testid="back"]')!.click();
    TestBed.tick();
    expect(navigate).toHaveBeenCalledExactlyOnceWith('/battles', { replaceUrl: true });
  });
});
