import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { LanguageService } from '../../services/language.service';
import { POKEMON_URL } from '../../services/pokemon-detail.service';
import { snapshotHtml } from '../../testing/html';
import { pokemonListResponse } from '../../testing/pokemon';
import { flushPokemonDetail } from '../../testing/pokemon-detail';
import { toPokemonList } from '../../transformer/pokemon.transformer';
import { PokemonDetailComponent } from './pokemon-detail';

describe('PokemonDetailComponent', () => {
  const pool = toPokemonList(pokemonListResponse('pichu', 'pikachu', 'raichu'));

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    TestBed.inject(LanguageService).use('en');
  });

  afterEach(() => localStorage.clear());

  function setup() {
    const fixture = TestBed.createComponent(PokemonDetailComponent);
    fixture.componentRef.setInput('pokemon', pool[1]);
    fixture.componentRef.setInput('pool', pool);
    fixture.componentRef.setInput('capturedIds', new Set([2]));
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    const element = fixture.nativeElement as HTMLElement;
    const load = async () => {
      flushPokemonDetail(http, 2);
      await fixture.whenStable();
    };
    return { fixture, element, http, closed, load };
  }

  it('shows the details, following the language', async () => {
    const { fixture, element, load } = setup();
    expect(element.querySelector('[role="status"]')?.textContent).toContain('Loading details');

    await load();

    const text = () => element.textContent!.replace(/\s+/g, ' ');
    expect(text()).toContain('No. 002 Pikachu');
    const types = () =>
      [...element.querySelectorAll('app-type-label')].map((label) => label.textContent!.trim());
    expect(types()).toEqual(['Electric']);
    expect(text()).toContain('0.4 m');
    expect(text()).toContain('♂ 50% · ♀ 50%');
    expect(text()).toContain('Total125');
    expect([...element.querySelectorAll('figcaption')].map((c) => c.textContent?.trim())).toEqual([
      '???',
      'Pikachu',
      '???',
    ]);
    expect(snapshotHtml(element)).toMatchSnapshot();

    TestBed.inject(LanguageService).use('es');
    await TestBed.inject(LanguageService).ready();
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    expect(types()).toEqual(['Eléctrico']);
    expect(text()).toContain('Electricidad Estática');
  });

  it('closes with the button, Escape or a click outside the card', async () => {
    const { element, closed, load } = setup();
    await load();
    const dialog = element.querySelector('dialog')!;

    element.querySelector('article')!.click();
    expect(closed).not.toHaveBeenCalled();

    element.querySelector<HTMLButtonElement>('button[aria-label="Close"]')!.click();
    dialog.click();
    const escape = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(escape);

    expect(closed).toHaveBeenCalledTimes(3);
    expect(escape.defaultPrevented).toBe(true);
  });

  it('lets the user retry when the details cannot be loaded', async () => {
    const { fixture, element, http } = setup();

    http.expectOne(`${POKEMON_URL}/2`).flush('boom', { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Could not load');

    element.querySelector<HTMLButtonElement>('.screen-action')!.click();
    TestBed.tick();
    http.expectOne(`${POKEMON_URL}/2`);
  });
});
