import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FIRST_GENERATION_URL } from '../services/pokemon.service';
import { PokedexComponent } from './pokedex.component';

describe('PokedexComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  function setup() {
    const fixture = TestBed.createComponent(PokedexComponent);
    TestBed.tick();

    return {
      fixture,
      element: fixture.nativeElement as HTMLElement,
      http: TestBed.inject(HttpTestingController),
    };
  }

  it('shows a card for every loaded pokemon', async () => {
    const { fixture, element, http } = setup();
    expect(element.querySelector('[role="status"]')).not.toBeNull();

    http.expectOne(FIRST_GENERATION_URL).flush({
      count: 2,
      next: null,
      previous: null,
      results: [
        { name: 'bulbasaur', url: 'https://pokeapi.co/api/v2/pokemon/1/' },
        { name: 'ivysaur', url: 'https://pokeapi.co/api/v2/pokemon/2/' },
      ],
    });
    await fixture.whenStable();

    expect(element.querySelectorAll('app-pokemon-card')).toHaveLength(2);
    expect(element.innerHTML).toMatchSnapshot();
  });

  it('lets the user retry when the request fails', async () => {
    const { fixture, element, http } = setup();

    http.expectOne(FIRST_GENERATION_URL).flush('boom', { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Could not load');

    element.querySelector('button')!.click();
    TestBed.tick();
    http.expectOne(FIRST_GENERATION_URL);
  });
});
