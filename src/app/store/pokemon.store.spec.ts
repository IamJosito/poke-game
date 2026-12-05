import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PokemonStore } from './pokemon.store';

const URL = 'https://pokeapi.co/api/v2/pokemon?limit=151';

describe('PokemonStore', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  it('is loading only while the request is running', () => {
    const store = TestBed.inject(PokemonStore);
    expect(store.loading()).toBe(false);

    store.fetchMinimumPokemons();
    expect(store.loading()).toBe(true);

    TestBed.inject(HttpTestingController)
      .expectOne(URL)
      .flush({
        count: 1,
        next: null,
        previous: null,
        results: [{ name: 'bulbasaur', url: 'https://pokeapi.co/api/v2/pokemon/1/' }],
      });

    expect(store.loading()).toBe(false);
    expect(store.pokemons()[0].name).toBe('Bulbasaur');
  });

  it('exposes an error when the request fails', () => {
    const store = TestBed.inject(PokemonStore);

    store.fetchMinimumPokemons();
    TestBed.inject(HttpTestingController)
      .expectOne(URL)
      .flush('boom', { status: 500, statusText: 'Server Error' });

    expect(store.loading()).toBe(false);
    expect(store.error()).not.toBeNull();
  });
});
