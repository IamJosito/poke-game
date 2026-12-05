import { snapshotHtml } from '../testing/html';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AUTH_URL } from '../services/auth.service';
import { CAPTURES_URL } from '../services/capture.service';
import { storeSession } from '../testing/session';
import { FIRST_GENERATION_URL } from '../services/pokemon.service';
import { PokedexComponent } from './pokedex.component';

describe('PokedexComponent', () => {
  afterEach(() => localStorage.clear());

  beforeEach(() => {
    storeSession();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  function setup() {
    const fixture = TestBed.createComponent(PokedexComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(CAPTURES_URL).flush({ pokemonIds: [] });
    http.expectOne(`${AUTH_URL}/me`).flush({ id: 1, username: 'ash' });

    return { fixture, element: fixture.nativeElement as HTMLElement, http };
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
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('unlocks a pokemon when it is clicked', async () => {
    const { fixture, element, http } = setup();
    http.expectOne(FIRST_GENERATION_URL).flush({
      count: 1,
      next: null,
      previous: null,
      results: [{ name: 'bulbasaur', url: 'https://pokeapi.co/api/v2/pokemon/1/' }],
    });
    await fixture.whenStable();

    element.querySelector<HTMLButtonElement>('li > button')!.click();
    http.expectOne(`${CAPTURES_URL}/1`).flush({ pokemonId: 1 });
    await fixture.whenStable();

    expect(element.querySelector('li > button')).toBeNull();
    expect(element.querySelector('h2')?.textContent?.trim()).toBe('Bulbasaur');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('lets the user retry when the request fails', async () => {
    const { fixture, element, http } = setup();

    http.expectOne(FIRST_GENERATION_URL).flush('boom', { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Could not load');

    element.querySelector<HTMLButtonElement>('[role="alert"] + p-button button')!.click();
    TestBed.tick();
    http.expectOne(FIRST_GENERATION_URL);
  });
});
