import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { createEnvironmentInjector, EnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ARCADE_URL } from '../services/arcade.service';
import { CAPTURES_URL } from '../services/capture.service';
import { POKEMON_LIST_URL } from '../services/pokemon.service';
import { capturesOf, captureResultOf, copyOf, flushEncounter } from '../testing/captures';
import { pokemonListResponse } from '../testing/pokemon';
import { flushPokemonDetail } from '../testing/pokemon-detail';
import { settle } from '../testing/inventory';
import { REPUTATION_URL } from '../services/reputation.service';
import { HeldItemStore } from '../store/held-item.store';
import { storeSession } from '../testing/session';
import { CaughtItem } from '../models/capture.model';
import { GameActivity } from './game-activity';
import { ENCOUNTER_MODE, EncounterMode, WildEncounter } from './wild-encounter';
import { fakeImages } from '../testing/image';

describe('WildEncounter', () => {
  afterEach(() => localStorage.clear());

  function setup(mode: EncounterMode, session = true, images = fakeImages({ cached: true })) {
    storeSession(session ? undefined : null);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        images.provider,
        WildEncounter,
        { provide: ENCOUNTER_MODE, useValue: mode },
      ],
    });
    const encounter = TestBed.inject(WildEncounter);
    return { encounter, http: TestBed.inject(HttpTestingController) };
  }

  const reset = `${REPUTATION_URL}/streak/reset`;

  it('loses the streak of the reputation when a Pokémon of the story gets away', () => {
    const { encounter, http } = setup('story');
    encounter.escape();

    http.expectOne(reset).flush(null, { status: 204, statusText: 'No Content' });
    http.expectNone(`${ARCADE_URL}/escapes`);
  });

  it('loses it too when the story is left', () => {
    const { http } = setup('story');
    const left = createEnvironmentInjector([WildEncounter], TestBed.inject(EnvironmentInjector));
    left.get(WildEncounter);
    http.expectNone(reset);
    left.destroy();

    http.expectOne(reset).flush(null, { status: 204, statusText: 'No Content' });
  });

  it('leaves the streak of the arcade to its own endpoints', () => {
    const { encounter, http } = setup('arcade');
    encounter.escape();

    http.expectOne(`${ARCADE_URL}/escapes`).flush({});
    http.expectNone(reset);
  });

  it('says which minigame of the arcade is on screen, and never one of the story', async () => {
    for (const mode of ['arcade', 'story'] as const) {
      const { encounter, http } = setup(mode);
      const { arcade } = TestBed.inject(GameActivity);
      TestBed.tick();
      http.match(CAPTURES_URL).forEach((request) => request.flush(capturesOf([])));
      http.expectOne(POKEMON_LIST_URL).flush(pokemonListResponse('bulbasaur'));
      await settle();
      if (mode === 'story') {
        encounter.search();
        await flushEncounter(http, { pokemonId: 1 });
      } else {
        encounter.play('memory');
        expect(arcade()).toBeNull();
      }
      flushPokemonDetail(http, 1);
      await settle();
      TestBed.tick();
      expect(encounter.game()).not.toBeNull();
      expect(arcade()).toBe(mode === 'arcade' ? 'memory' : null);

      encounter.stop();
      TestBed.tick();
      expect(arcade()).toBeNull();
      TestBed.resetTestingModule();
    }
  });

  it('brings no Pokémon before its artwork, which nothing has downloaded yet', async () => {
    const images = fakeImages();
    const { encounter, http } = setup('story', true, images);
    TestBed.tick();
    http.expectOne(CAPTURES_URL).flush(capturesOf([]));
    http.expectOne(POKEMON_LIST_URL).flush(pokemonListResponse('bulbasaur'));
    await settle();
    encounter.search();
    await flushEncounter(http, { pokemonId: 1 });
    flushPokemonDetail(http, 1);
    await settle();
    expect(images.urls().map((url) => url.split('/pokemon/')[1])).toEqual([
      'other/official-artwork/1.png',
    ]);
    expect(encounter.searching()).toBe(true);
    expect(encounter.wild()).toBeNull();

    images.images[0].load();
    await settle();
    expect(encounter.wild()!.id).toBe(1);
    expect(encounter.searching()).toBe(false);
  });

  it('asks for the next Pokémon once a catch is answered, and brings it when told', async () => {
    const { encounter, http } = setup('story');
    TestBed.tick();
    http.expectOne(CAPTURES_URL).flush(capturesOf([]));
    http.expectOne(POKEMON_LIST_URL).flush(pokemonListResponse('bulbasaur', 'ivysaur'));
    await settle();
    encounter.search();
    await flushEncounter(http, { pokemonId: 1 });
    flushPokemonDetail(http, 1);
    await settle();

    const capture = encounter.capture(1);
    expect(encounter.closing()).toBe('won');
    expect(encounter.acting()).toBe(true);
    expect(encounter.result()).toBeNull();
    // A new encounter would replace the one being caught
    http.expectNone((request) => request.url.endsWith('/encounters'));

    http
      .expectOne((request) => request.url.includes('/encounter/'))
      .flush(captureResultOf({ copy: copyOf({ pokemonId: 1 }), quantity: 1 }));
    await capture;
    expect(encounter.result()!.copy).toBe(1);
    await flushEncounter(http, { pokemonId: 2 });
    flushPokemonDetail(http, 2);

    encounter.advance();
    await settle();
    expect(encounter.wild()!.id).toBe(2);
    expect(encounter.closing()).toBeNull();
  });

  it('takes the item it held to the Bag at once, but not one that was paid', async () => {
    const { encounter, http } = setup('story');
    TestBed.tick();
    http.expectOne(CAPTURES_URL).flush(capturesOf([]));
    http.expectOne(POKEMON_LIST_URL).flush(pokemonListResponse('bulbasaur', 'ivysaur'));
    await settle();
    const refresh = vi.spyOn(TestBed.inject(HeldItemStore), 'refresh').mockResolvedValue();
    const catchHolding = async (heldItem: CaughtItem | null) => {
      encounter.search();
      await flushEncounter(http, { pokemonId: 1 });
      await settle();
      const capture = encounter.capture(1);
      http
        .expectOne((request) => request.url.includes('/encounter/'))
        .flush(captureResultOf({ copy: copyOf({ pokemonId: 1 }), heldItem }));
      await capture;
      await flushEncounter(http, { pokemonId: 2 });
    };
    encounter.search();
    await flushEncounter(http, { pokemonId: 1 });
    flushPokemonDetail(http, 1);
    await settle();

    await catchHolding({ id: 'leftovers', money: null });
    expect(encounter.result()!.heldItem).toEqual({ id: 'leftovers', money: null });
    expect(refresh).toHaveBeenCalledTimes(1);

    await catchHolding({ id: 'leftovers', money: 10_000 });
    expect(encounter.result()!.heldItem!.money).toBe(10_000);
    await catchHolding(null);
    expect(encounter.result()!.heldItem).toBeNull();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('asks for nothing without an account', () => {
    const { encounter, http } = setup('story', false);
    encounter.escape();

    http.expectNone(reset);
  });
});
