import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PokemonDetail } from '../models/pokemon-detail.model';
import { flushPokemonDetail } from '../testing/pokemon-detail';
import { POKEMON_URL, PokemonDetailService, SPECIES_URL } from './pokemon-detail.service';

describe('PokemonDetailService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  function setup() {
    const service = TestBed.inject(PokemonDetailService);
    const http = TestBed.inject(HttpTestingController);
    return { service, http };
  }

  it('asks for each pokemon only once', () => {
    const { service, http } = setup();
    const received: PokemonDetail[] = [];

    service.detail(25).subscribe((detail) => received.push(detail));
    flushPokemonDetail(http, 25);
    service.detail(25).subscribe((detail) => received.push(detail));

    expect(received).toHaveLength(2);
    expect(received[1]).toBe(received[0]);
    expect(received[0]).toMatchSnapshot();
  });

  it('asks again after a failure', () => {
    const { service, http } = setup();
    const failed = vi.fn();

    service.detail(25).subscribe({ error: failed });
    const species = http.expectOne(`${SPECIES_URL}/25`);
    http.expectOne(`${POKEMON_URL}/25`).flush('boom', { status: 500, statusText: 'Error' });
    expect(species.cancelled).toBe(true);
    expect(failed).toHaveBeenCalled();

    service.detail(25).subscribe();
    flushPokemonDetail(http, 25);
  });
});
