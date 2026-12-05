import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PokemonService } from './pokemon.service';

describe('PokemonService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  it('requests the 151 first generation pokemons', () => {
    TestBed.inject(PokemonService).getPokemons().subscribe();

    const http = TestBed.inject(HttpTestingController);
    http.expectOne('https://pokeapi.co/api/v2/pokemon?limit=151');
    http.verify();
  });
});
