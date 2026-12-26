import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { User } from '../models/auth.model';
import { PokemonCopy } from '../models/capture.model';
import { CAPTURES_URL, COPIES_URL } from '../services/capture.service';
import { FIRST_GENERATION_URL } from '../services/pokemon.service';
import { TRAINER_URL } from '../services/trainer.service';
import { WALLET_URL } from '../services/wallet.service';
import { capturesOf, copyOf } from '../testing/captures';
import { snapshotHtml } from '../testing/html';
import { flushInventory, settle } from '../testing/inventory';
import { pokemonListResponse } from '../testing/pokemon';
import { ASH_SESSION, storeSession } from '../testing/session';
import { TrainerCardPageComponent } from './trainer-card-page.component';

const ASH: User = { ...ASH_SESSION.user, trainerSprite: null, cardStyle: null };

const NAMES = [
  'bulbasaur',
  'ivysaur',
  'venusaur',
  'charmander',
  'charmeleon',
  'charizard',
  'squirtle',
  'wartortle',
];

/** One copy of each Pokémon, caught on the day of its place in the list */
function copiesOf(ids: number[]): PokemonCopy[] {
  return ids.map((pokemonId, index) =>
    copyOf({
      id: index + 1,
      pokemonId,
      capturedAt: `2026-12-0${index + 1}T10:00:00Z`,
      box: 1,
      slot: index,
    }),
  );
}

describe('TrainerCardPageComponent', () => {
  afterEach(() => {
    localStorage.clear();
    document.body.replaceChildren();
  });

  async function setup({
    user = ASH,
    captured = [1, 2, 3],
    copies = copiesOf([2, 3, 1]),
    cosmetics = [] as string[],
  } = {}) {
    storeSession({ ...ASH_SESSION, user });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    const fixture = TestBed.createComponent(TrainerCardPageComponent);
    // Focus only moves to elements of the document
    document.body.appendChild(fixture.nativeElement);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(CAPTURES_URL).flush(capturesOf(captured));
    http.expectOne(COPIES_URL).flush({ copies, boxSize: 30, boxes: 40 });
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse(...NAMES));
    await flushInventory(http, { cosmetics });
    await settle();
    http.expectOne(WALLET_URL).flush({ pokedollars: 12450, shinyTokens: 0 });
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
      element.querySelector<T>(selector);
    const press = async (selector: string) => {
      find(selector)!.click();
      await fixture.whenStable();
    };
    const team = () =>
      [...element.querySelectorAll('[data-testid="team"] img')].map(
        (img) => (img as HTMLImageElement).alt,
      );
    return { fixture, element, find, press, team, http };
  }

  it('shows the classic card with its team, its medals and its buttons', async () => {
    const { element, find, team } = await setup();

    expect(element.querySelector('.pg-ph h1')?.textContent).toBe('Trainer card');
    expect(element.querySelector('.pg-ph a')?.getAttribute('href')).toBe('/');
    expect(find('[data-testid="change-design"]')!.getAttribute('href')).toBe('/card/designs');
    expect(find('app-classic-card [data-testid="change-character"]')).not.toBeNull();
    // The latest captures first
    expect(team()).toEqual(['Bulbasaur', 'Venusaur', 'Ivysaur']);
    expect(element.querySelectorAll('[aria-label^="Medal"]')).toHaveLength(8);
    expect(snapshotHtml(find('[data-card]')!.parentElement!)).toMatchSnapshot();
  });

  it('keeps six species in the team, without repeating any', async () => {
    const { team } = await setup({
      captured: [1, 2, 3, 4, 5, 6, 7, 8],
      copies: copiesOf([1, 2, 3, 4, 5, 6, 7, 8, 1]),
    });

    expect(team()).toEqual([
      'Bulbasaur',
      'Wartortle',
      'Squirtle',
      'Charizard',
      'Charmeleon',
      'Charmander',
    ]);
  });

  it('puts another design in the place of the card, without telling anything twice', async () => {
    const { element, find } = await setup({
      user: { ...ASH, cardStyle: 'hologram' },
      cosmetics: ['card-style:hologram'],
    });

    expect(find('[data-card] app-hologram-card')).not.toBeNull();
    expect(element.querySelectorAll('[data-testid="team"]')).toHaveLength(1);
    expect(element.querySelectorAll('[aria-label^="Medal"]')).toHaveLength(8);
    expect(element.querySelectorAll('[data-testid="change-character"]')).toHaveLength(1);
  });

  it('tells a trainer without Pokémon how to catch some', async () => {
    const { find, team } = await setup({ captured: [], copies: [] });

    expect(team()).toEqual([]);
    expect(find('[data-testid="team-empty"] a')!.getAttribute('href')).toBe('/minigames');
  });

  it('opens the characters and shows the one chosen, then takes the focus back', async () => {
    const { find, press, http } = await setup();

    await press('[data-testid="change-character"]');
    await press('[data-sprite="lyra"]');
    http.expectOne(TRAINER_URL).flush({ ...ASH, trainerSprite: 'lyra' });
    await vi.waitFor(() =>
      expect(find('[data-card] img[alt="Lyra"]')?.getAttribute('src')).toBe(
        '/assets/trainers/lyra.png',
      ),
    );

    await press('[data-testid="back-to-card"]');
    expect(find('app-character-picker')).toBeNull();
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(find('[data-testid="change-character"]')),
    );
  });
});
