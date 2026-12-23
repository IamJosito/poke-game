import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { loadCatalog } from '../catalog/pokedex-catalog';
import { PokemonCopy } from '../models/capture.model';
import { CAPTURES_URL, COPIES_URL } from '../services/capture.service';
import { FIRST_GENERATION_URL } from '../services/pokemon.service';
import { PRICES_URL } from '../services/price.service';
import { WALLET_URL } from '../services/wallet.service';
import { ToastService } from '../shared/Toast/toast.service';
import { copyOf } from '../testing/captures';
import { snapshotHtml } from '../testing/html';
import { settle } from '../testing/inventory';
import { pokemonListResponse } from '../testing/pokemon';
import { ASH_SESSION, storeSession } from '../testing/session';
import { TrainingComponent } from './training.component';

const BULBASAUR: PokemonCopy = copyOf({
  id: 1,
  pokemonId: 1,
  teamSlot: 0,
  box: null,
  slot: null,
  level: 5,
  ability: 'overgrow',
  nature: 'modest',
  statPoints: { hp: 4, attack: 0, defense: 0, specialAttack: 0, specialDefense: 0, speed: 0 },
});
const IVYSAUR: PokemonCopy = copyOf({ id: 2, pokemonId: 2, level: 20, nickname: 'Ivy' });

describe('TrainingComponent', () => {
  afterEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    vi.restoreAllMocks();
  });

  async function setup(options: { loggedIn?: boolean; money?: number } = {}) {
    const loggedIn = options.loggedIn ?? true;
    storeSession(loggedIn ? ASH_SESSION : null);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const catalog = await loadCatalog();
    const fixture = TestBed.createComponent(TrainingComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    if (loggedIn) {
      http.expectOne(CAPTURES_URL).flush({ captures: [] });
      http.expectOne(COPIES_URL).flush({ copies: [BULBASAUR, IVYSAUR], boxSize: 30, boxes: 3 });
      http.expectOne(PRICES_URL).flush({ prices: [{ kind: 'training', id: 'point', price: 10 }] });
    }
    http.match(FIRST_GENERATION_URL).forEach((request) => {
      request.flush(pokemonListResponse('bulbasaur', 'ivysaur'));
    });
    await fixture.whenStable();
    http
      .match(WALLET_URL)
      .forEach((request) => request.flush({ pokedollars: options.money ?? 5000, shinyTokens: 0 }));
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
      element.querySelector<T>(selector);
    const text = (selector: string) => find(selector)?.textContent?.replace(/\s+/g, ' ').trim();
    const click = async (selector: string) => {
      find(selector)!.click();
      await fixture.whenStable();
    };
    const toasts = () =>
      TestBed.inject(ToastService)
        .toasts()
        .map(({ ok, message }) => [ok, message]);
    return { fixture, http, element, find, text, click, catalog, toasts };
  }

  it('asks a visitor to log in, as they cannot train', async () => {
    const { find, element } = await setup({ loggedIn: false });

    expect(find('[data-guest]')).not.toBeNull();
    expect(find('[data-train]')).toBeNull();
    expect(find('[data-member]')).toBeNull();
    expect(snapshotHtml(element.querySelector('main')!)).toMatchSnapshot();
  });

  it('offers the team, and the stats of the one chosen with what is left to give', async () => {
    const { find, text, click, element } = await setup();

    expect(find('[data-member="1"]')).not.toBeNull();
    expect(find('[data-member="2"]')).toBeNull();
    expect(find('[data-none]')).not.toBeNull();
    // Six places for the team, the empty ones too
    expect(element.querySelectorAll('[data-member], [data-empty-slot]')).toHaveLength(6);

    await click('[data-member="1"]');

    expect(text('[data-points-left]')).toBe('62 of 66 left');
    expect(text('[data-stat="hp"] [data-points]')).toBe('4 / 32');
    expect(find('[data-stat="specialAttack"] b > span')!.textContent).toBe('▲');
    expect(find('[data-stat="attack"] b > span')!.textContent).toBe('▼');
    expect(find('[data-stat="hp"] [data-new]')).toBeNull();
    expect(text('[data-total-value]')).toBe('₽0');
    expect(find<HTMLButtonElement>('[data-train]')!.disabled).toBe(true);
    expect(snapshotHtml(element.querySelector('main')!)).toMatchSnapshot();
  });

  it('moves the points with minus, plus, Min and Max, marks what changed and prices it', async () => {
    const { find, text, click } = await setup();
    await click('[data-member="1"]');

    await click('[data-plus="attack"]');
    await click('[data-plus="attack"]');
    expect(text('[data-stat="attack"] [data-points]')).toBe('2 / 32');
    expect(find('[data-stat="attack"] [data-new]')).not.toBeNull();
    // 2 points at the 10 ₽ an admin set
    expect(text('[data-total-value]')).toBe('₽20');
    expect(find<HTMLButtonElement>('[data-train]')!.disabled).toBe(false);

    await click('[data-max="defense"]');
    expect(text('[data-stat="defense"] [data-points]')).toBe('32 / 32');
    await click('[data-max="speed"]');
    // 66 - 4 - 2 - 32 = 28 are left for the speed
    expect(text('[data-stat="speed"] [data-points]')).toBe('28 / 32');
    expect(text('[data-points-left]')).toBe('0 of 66 left');
    expect(find<HTMLButtonElement>('[data-plus="hp"]')!.disabled).toBe(true);

    await click('[data-min="speed"]');
    await click('[data-minus="attack"]');
    expect(text('[data-stat="speed"] [data-points]')).toBe('0 / 32');
    expect(text('[data-stat="attack"] [data-points]')).toBe('1 / 32');
    // Taking a point off costs as much as giving it
    await click('[data-min="hp"]');
    expect(text('[data-total-value]')).toBe('₽370');

    await click('[data-reset]');
    expect(text('[data-total-value]')).toBe('₽0');
    expect(text('[data-stat="hp"] [data-points]')).toBe('4 / 32');
  });

  it('says how much is missing when the money does not reach', async () => {
    const { find, text, click } = await setup({ money: 15 });
    await click('[data-member="1"]');

    await click('[data-plus="attack"]');
    expect(find('[data-missing]')).toBeNull();
    await click('[data-plus="attack"]');
    await click('[data-plus="attack"]');

    expect(text('[data-missing]')).toBe('You are 15 ₽ short');
    expect(find<HTMLButtonElement>('[data-train]')!.disabled).toBe(true);
  });

  it('changes a move among those its species learns, charging only the new ones', async () => {
    const { find, element, text, click } = await setup();
    await click('[data-member="1"]');

    await click('[data-slot="1"]');
    const offered = [...element.querySelectorAll('[data-move]')].map((row) =>
      row.getAttribute('data-move'),
    );
    // Bulbasaur at level 5: no Sleep Powder, which comes at level 15, nor Surf, which it never learns
    expect(offered).toEqual(
      expect.arrayContaining(['growl', 'tackle', 'vine-whip', 'sludge-bomb', 'synthesis']),
    );
    expect(offered).not.toContain('sleep-powder');
    expect(offered).not.toContain('surf');
    expect(text('[data-move="vine-whip"] [data-move-way]')).toBe('Level 3');
    expect(find<HTMLButtonElement>('[data-move="tackle"]')!.disabled).toBe(true);
    expect(find('[data-move-empty]')).not.toBeNull();

    await click('[data-move="vine-whip"]');
    expect(find('[data-move-modal]')).toBeNull();
    expect(text('[data-slot="1"]')).toContain('Vine Whip');
    expect(find('[data-slot="1"] [data-new]')).not.toBeNull();
    expect(text('[data-total-value]')).toBe('₽250');

    // The only move left cannot be emptied
    await click('[data-slot="1"]');
    await click('[data-move-empty]');
    await click('[data-slot="0"]');
    expect(find('[data-move-empty]')).toBeNull();
  });

  it.each([
    ['machine', 'sludge-bomb', 'TM', 'Sludge Bomb'],
    ['tutor', 'synthesis', 'Tutor', 'Synthesis'],
    ['egg', 'petal-dance', 'Egg', 'Petal Dance'],
  ])('teaches a move of %s for the price of any other', async (method, move, way, name) => {
    const { element, text, click, http } = await setup();
    await click('[data-member="1"]');
    await click('[data-slot="1"]');
    await click(`[data-method-filters] [data-filter="${method}"]`);
    const ways = [...element.querySelectorAll('[data-move-way]')].map((tag) => tag.textContent);
    expect(new Set(ways)).toEqual(new Set([way]));

    await click(`[data-move="${move}"]`);
    expect(text('[data-slot="1"]')).toContain(name);
    expect(text('[data-total-value]')).toBe('₽250');
    await click('[data-train]');
    const { body } = http.expectOne(`${COPIES_URL}/1/training`).request;
    expect(body).toMatchObject({ moves: ['tackle', move, null, null] });
  });

  it('changes the nature and the ability, charging each', async () => {
    const { find, element, text, click, fixture } = await setup();
    await click('[data-member="1"]');
    expect(text('[data-nature-button]')).toContain('Modest');

    await click('[data-nature-button]');
    await click('[data-nature="bold"]');
    expect(text('[data-nature-button]')).toContain('Bold');
    expect(find('[data-nature] [data-new]')).not.toBeNull();
    expect(text('[data-total-value]')).toBe('₽500');

    await click('[data-ability-select] [data-select-trigger]');
    const options = [
      ...element.querySelectorAll<HTMLElement>('[data-ability-select] [data-option]'),
    ];
    expect(options.map((option) => option.dataset['option'])).toEqual(['overgrow', 'chlorophyll']);
    await click('[data-ability-select] [data-option="chlorophyll"]');
    await fixture.whenStable();
    const { abilities } = await loadCatalog();
    expect(text('[data-ability-description] p')).toBe(abilities['chlorophyll'].desc.en);
    expect(find('[data-ability-effect]')!.textContent).toBe(abilities['chlorophyll'].effect.en);
    expect(find('[data-ability] [data-new]')).not.toBeNull();
    expect(text('[data-total-value]')).toBe('₽1,000');
  });

  it('trains: sends everything, keeps the copy and the balance and says it was done', async () => {
    const { http, find, text, click, fixture, toasts } = await setup();
    await click('[data-member="1"]');
    await click('[data-plus="attack"]');
    await click('[data-plus="attack"]');

    await click('[data-train]');
    const request = http.expectOne(`${COPIES_URL}/1/training`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      points: [4, 2, 0, 0, 0, 0],
      moves: ['tackle', null, null, null],
      nature: 'modest',
      ability: 'overgrow',
    });
    request.flush({
      copy: {
        ...BULBASAUR,
        statPoints: { ...BULBASAUR.statPoints, attack: 2 },
        stats: { ...BULBASAUR.stats, attack: 12 },
      },
      balance: { pokedollars: 4980, shinyTokens: 0 },
    });
    await settle();
    await fixture.whenStable();

    expect(toasts()).toEqual([[true, 'Bulbasaur has been trained.']]);
    expect(text('[data-stat="attack"] [data-points]')).toBe('2 / 32');
    expect(text('[data-total-value]')).toBe('₽0');
    expect(find('[data-stat="attack"] [data-new]')).toBeNull();
    expect(text('[data-total]')).toContain('₽4,980');
    expect(fixture.componentInstance['dirty']()).toBe(false);
  });

  it('shows why the server refused it, and keeps what was written', async () => {
    const { http, find, text, click, fixture } = await setup();
    await click('[data-member="1"]');
    await click('[data-plus="attack"]');
    await click('[data-train]');

    http
      .expectOne(`${COPIES_URL}/1/training`)
      .flush({ code: 'NOT_ENOUGH_MONEY' }, { status: 402, statusText: 'Payment Required' });
    await settle();
    await fixture.whenStable();

    expect(text('[data-error]')).toBe('You do not have enough pokédollars.');
    expect(text('[data-stat="attack"] [data-points]')).toBe('1 / 32');

    await click('[data-plus="attack"]');
    expect(find('[data-error]')).toBeNull();
    await click('[data-train]');
    http
      .expectOne(`${COPIES_URL}/1/training`)
      .flush(null, { status: 500, statusText: 'Server Error' });
    await settle();
    await fixture.whenStable();
    expect(text('[data-error]')).toBe('The training could not be done. Please try again.');
  });

  it('picks a Pokémon of the Box, who shows below without taking a place of the team', async () => {
    const { find, text, click, element } = await setup();

    await click('[data-from-box]');
    await click('[data-copy="2"]');

    expect(find('[data-box-picker]')).toBeNull();
    expect(find('[data-member="2"]')).toBeNull();
    expect(text('[data-stats]')).toContain('Ivy');
    expect(text('[data-stats]')).toContain('Lv. 20');
    // It marks no place of the team
    expect(element.querySelector('[data-member][aria-pressed="true"]')).toBeNull();
  });

  it('asks before leaving or changing Pokémon with changes that are not saved', async () => {
    const { fixture, find, click, text } = await setup();
    const page = fixture.componentInstance;
    await click('[data-member="1"]');
    expect(page.canLeave()).toBe(true);

    await click('[data-plus="attack"]');
    const leaving = page.canLeave() as Promise<boolean>;
    await fixture.whenStable();
    expect(find('app-confirm-dialog')!.textContent).toContain('Leave without training?');
    await click('app-confirm-dialog [data-close-x]');
    expect(await leaving).toBe(false);
    expect(find('app-confirm-dialog')).toBeNull();

    await click('[data-from-box]');
    await click('[data-copy="2"]');
    expect(find('app-confirm-dialog')).not.toBeNull();
    await click('app-confirm-dialog [data-confirm]');
    await settle();
    await fixture.whenStable();
    expect(text('[data-stats]')).toContain('Ivy');
    expect(page.canLeave()).toBe(true);

    await click('[data-plus="attack"]');
    const away = page.canLeave() as Promise<boolean>;
    await fixture.whenStable();
    await click('app-confirm-dialog [data-confirm]');
    expect(await away).toBe(true);
  });
});
