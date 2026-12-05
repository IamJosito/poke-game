import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FIRST_GENERATION_URL } from '../services/pokemon.service';
import { PokemonStore } from './pokemon.store';

const RESPONSE = {
  count: 1,
  next: null,
  previous: null,
  results: [{ name: 'bulbasaur', url: 'https://pokeapi.co/api/v2/pokemon/1/' }],
};

describe('PokemonStore', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  function setup() {
    const store = TestBed.inject(PokemonStore);
    const http = TestBed.inject(HttpTestingController);
    TestBed.tick();

    const settle = () => TestBed.inject(ApplicationRef).whenStable();
    const state = () => ({
      pokemons: store.pokemons(),
      loading: store.loading(),
      error: store.error(),
    });

    return { store, http, settle, state };
  }

  it('loads the first generation', async () => {
    const { http, settle, state } = setup();
    expect(state()).toMatchSnapshot('loading');

    http.expectOne(FIRST_GENERATION_URL).flush(RESPONSE);
    await settle();

    expect(state()).toMatchSnapshot('loaded');
    http.verify();
  });

  it('exposes an error and recovers on reload', async () => {
    const { store, http, settle, state } = setup();

    http.expectOne(FIRST_GENERATION_URL).flush('boom', { status: 500, statusText: 'Error' });
    await settle();
    expect(state()).toMatchSnapshot('failed');

    store.reload();
    TestBed.tick();
    http.expectOne(FIRST_GENERATION_URL).flush(RESPONSE);
    await settle();

    expect(store.error()).toBeNull();
    expect(store.pokemons()).toHaveLength(1);
    http.verify();
  });
});
