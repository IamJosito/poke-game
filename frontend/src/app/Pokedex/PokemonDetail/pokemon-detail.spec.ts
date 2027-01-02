import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { AUTH_URL } from '../../services/auth.service';
import { CAPTURES_URL } from '../../services/capture.service';
import { LanguageService } from '../../services/language.service';
import { POKEMON_URL } from '../../services/pokemon-detail.service';
import { POKEMON_LIST_URL } from '../../services/pokemon.service';
import { capturesOf } from '../../testing/captures';
import { snapshotHtml } from '../../testing/html';
import { pokemonListResponse } from '../../testing/pokemon';
import { flushPokemonDetail } from '../../testing/pokemon-detail';
import { storeSession } from '../../testing/session';
import { PokemonDetailComponent } from './pokemon-detail';

describe('PokemonDetailComponent', () => {
  const params = new BehaviorSubject(convertToParamMap({ id: '2' }));

  beforeEach(() => {
    storeSession();
    params.next(convertToParamMap({ id: '2' }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { paramMap: params } },
      ],
    });
    TestBed.inject(LanguageService).use('en');
  });

  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  async function setup(captured: number[] = [2]) {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(PokemonDetailComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(CAPTURES_URL).flush(capturesOf(captured));
    http.expectOne(`${AUTH_URL}/me`).flush({ id: 1, username: 'ash' });
    http.expectOne(POKEMON_LIST_URL).flush(pokemonListResponse('pichu', 'pikachu', 'raichu'));
    // The lists arrive a turn after their requests are answered
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
    const element = fixture.nativeElement as HTMLElement;
    const load = async () => {
      flushPokemonDetail(http, 2);
      await fixture.whenStable();
      await vi.waitFor(() => expect(element.querySelector('[data-breeding]')).not.toBeNull());
    };
    const text = () => element.textContent!.replace(/\s+/g, ' ');
    return { fixture, element, http, navigate, load, text };
  }

  it('shows the details, following the language', async () => {
    const { fixture, element, load, text, navigate } = await setup();
    expect(element.querySelector('[role="status"]')?.textContent).toContain('Loading details');

    await load();

    expect(text()).toContain('No. 002');
    const types = () =>
      [...element.querySelectorAll('app-type-label')].map((label) => label.textContent!.trim());
    expect(types()).toEqual(['Electric']);
    expect(text()).toContain('0.4 m');
    expect(text()).toContain('♂ 50% · ♀ 50%');
    expect(text()).toContain('Total 125');
    expect([...element.querySelectorAll('figcaption')].map((c) => c.textContent?.trim())).toEqual([
      '???',
      'Pikachu',
      '???',
    ]);
    expect(element.querySelector('[data-testid="back"]')?.getAttribute('href')).toBe('/pokedex');
    expect(navigate).not.toHaveBeenCalled();
    expect(snapshotHtml(element.querySelector('main')!)).toMatchSnapshot();

    TestBed.inject(LanguageService).use('es');
    await TestBed.inject(LanguageService).ready();
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    expect(types()).toEqual(['Eléctrico']);
    expect(text()).toContain('Electricidad Estática');
  });

  it.each([
    ['one not caught', '1'],
    ['one that does not exist', '999'],
  ])('goes back to the Pokédex for %s', async (_, id) => {
    params.next(convertToParamMap({ id }));
    const { http, navigate, fixture } = await setup();
    await fixture.whenStable();

    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/pokedex'], { replaceUrl: true });
    http.expectNone(`${POKEMON_URL}/${id}`);
  });

  it('lets the user retry when the details cannot be loaded', async () => {
    const { fixture, element, http } = await setup();

    http.expectOne(`${POKEMON_URL}/2`).flush('boom', { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Could not load');

    element.querySelector<HTMLButtonElement>('[data-retry]')!.click();
    TestBed.tick();
    http.expectOne(`${POKEMON_URL}/2`);
  });
});
