import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { loadHeldItems } from '../../catalog/held-items';
import { loadCatalog } from '../../catalog/pokedex-catalog';
import { AdminUser } from '../../models/admin.model';
import { PokemonDetail } from '../../models/pokemon-detail.model';
import { ADMIN_URL } from '../../services/admin.service';
import { AUTH_URL } from '../../services/auth.service';
import { CAPTURES_URL } from '../../services/capture.service';
import { PokemonDetailService } from '../../services/pokemon-detail.service';
import { FIRST_GENERATION_URL } from '../../services/pokemon.service';
import { ToastService } from '../../shared/Toast/toast.service';
import { snapshotHtml } from '../../testing/html';
import { pokemonListResponse } from '../../testing/pokemon';
import { OAK_ADMIN_SESSION, storeSession } from '../../testing/session';
import { GivePokemonComponent } from './give-pokemon';

const USERS_URL = `${ADMIN_URL}/users`;
const OAK: AdminUser = { id: 7, username: 'oak', role: 'ADMIN' };
const BROCK: AdminUser = { id: 3, username: 'brock', role: 'USER' };

const DETAIL = {
  id: 1,
  femaleRatio: 0.125,
  stats: [
    { name: 'hp', value: 45 },
    { name: 'attack', value: 49 },
    { name: 'defense', value: 49 },
    { name: 'special-attack', value: 65 },
    { name: 'special-defense', value: 65 },
    { name: 'speed', value: 45 },
  ],
} as unknown as PokemonDetail;

describe('GivePokemonComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  async function setup() {
    storeSession(OAK_ADMIN_SESSION);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ user: '3' }) } },
        },
        { provide: PokemonDetailService, useValue: { detail: () => of(DETAIL) } },
      ],
    });
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const catalog = await loadCatalog();
    await loadHeldItems();
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(GivePokemonComponent);
    const element = fixture.nativeElement as HTMLElement;
    const toasts = TestBed.inject(ToastService);
    const settle = async () => {
      await fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve));
      await fixture.whenStable();
    };
    TestBed.tick();
    http
      .expectOne(FIRST_GENERATION_URL)
      .flush(pokemonListResponse('bulbasaur', 'ivysaur', 'venusaur'));
    http.expectOne((request) => request.url === USERS_URL).flush({ users: [OAK, BROCK], total: 2 });
    TestBed.tick();
    http.match(`${AUTH_URL}/me`).forEach((request) => request.flush(OAK_ADMIN_SESSION.user));
    http.match(CAPTURES_URL).forEach((request) => request.flush({ captures: [] }));
    http.match('/api/wallet').forEach((request) => request.flush({}));
    await settle();

    const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
      element.querySelector<T>(selector)!;
    const click = async (selector: string) => {
      find(selector).click();
      await settle();
    };
    const pick = async (selector: string, label: string) => {
      const field = find<HTMLInputElement>(`${selector} input`);
      field.value = label;
      field.dispatchEvent(new Event('input'));
      await settle();
      [...element.querySelectorAll<HTMLElement>(`${selector} [role="option"]`)]
        .find((option) => option.textContent?.trim() === label)!
        .click();
      await settle();
    };
    const type = async (selector: string, value: string, event = 'change') => {
      const field = find<HTMLInputElement>(selector);
      field.value = value;
      field.dispatchEvent(new Event(event));
      await settle();
    };
    return { catalog, http, element, find, click, pick, type, settle, toasts };
  }

  it('shows the form for the account of the query', async () => {
    const { element, find, pick } = await setup();
    expect(find<HTMLInputElement>('[data-account] input').value).toBe('brock');
    expect(find<HTMLButtonElement>('[data-give]').disabled).toBe(true);
    await pick('[data-species]', '#001 Bulbasaur');
    expect(find<HTMLButtonElement>('[data-give]').disabled).toBe(false);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('gives a Pokémon with all its data and says so in a notice', async () => {
    const { http, find, click, pick, type, toasts, catalog } = await setup();
    await pick('[data-species]', '#001 Bulbasaur');
    await click('[data-shiny]');
    await click('[data-level-step="10"]');
    await click('[data-level-step="-1"]');
    expect(find<HTMLInputElement>('[data-level]').value).toBe('14');
    await type('[data-experience]', '12');
    await click('[data-segment="female"]');
    await type('[data-nickname]', 'Bulby', 'input');
    await click('[data-plus="attack"]');
    await click('[data-max="speed"]');
    expect(find('[data-points-left]').textContent).toContain('33 of 66 left');

    // The nature changes the stats shown
    await click('[data-pick-nature]');
    const nature = Object.entries(catalog.natures).find(([, { up }]) => up === 'attack')![0];
    find<HTMLElement>(`[data-nature-modal] [data-nature="${nature}"]`).click();

    await click('[data-pick-move="0"]');
    const move = catalog.learnsets['1'].find(([, level]) => level <= 14)![0];
    find<HTMLElement>(`[data-move-modal] [data-move="${move}"]`).click();
    await click('[data-give]');
    const request = http.expectOne(`${USERS_URL}/3/pokemon`);
    expect(request.request.body).toMatchObject({
      pokemonId: 1,
      shiny: true,
      level: 14,
      quantity: 1,
      experience: 12,
      gender: 'female',
      nickname: 'Bulby',
      nature,
      moves: [move, null, null, null],
      points: [0, 1, 0, 0, 0, 32],
    });
    request.flush(null, { status: 201, statusText: 'Created' });
    await vi.waitFor(() =>
      expect(toasts.toasts().at(-1)).toMatchObject({
        ok: true,
        message: '1 × Bulbasaur given to brock',
      }),
    );
  });

  it('gives all the points to a stat, only to that one, and takes them all off', async () => {
    const { element, click, pick } = await setup();
    await pick('[data-species]', '#001 Bulbasaur');
    const points = (stat: string) =>
      element.querySelector(`[data-stat="${stat}"] [data-points]`)!.textContent!.trim();

    await click('[data-max="speed"]');
    expect(points('speed')).toBe('32 / 32');
    expect(points('hp')).toBe('0 / 32');

    await click('[data-min="speed"]');
    expect(points('speed')).toBe('0 / 32');
  });

  it('tells why the API refused it', async () => {
    const { http, click, pick, toasts } = await setup();
    await pick('[data-species]', '#002 Ivysaur');
    await click('[data-give]');
    http
      .expectOne(`${USERS_URL}/3/pokemon`)
      .flush({ error: 'full', code: 'BOXES_FULL' }, { status: 409, statusText: 'Conflict' });
    await vi.waitFor(() => expect(toasts.toasts().at(-1)?.ok).toBe(false));
    expect(toasts.toasts().at(-1)?.message).toContain('Boxes are full');
  });

  it('adds Pokémon with other data as other lines of a batch and sends it', async () => {
    const { element, http, find, click, pick, type, toasts } = await setup();
    await pick('[data-species]', '#003 Venusaur');
    await click('[data-add-to-batch]');
    await type('[data-nickname]', 'Big', 'input');
    await click('[data-add-to-batch]');
    expect(find('[data-open-batch]').textContent).toContain('(2)');
    expect(element.querySelector('[data-line]')).toBeNull();

    await click('[data-open-batch]');
    expect(element.querySelectorAll('[data-line]')).toHaveLength(2);
    expect(snapshotHtml(element)).toMatchSnapshot();

    await click('[data-confirm]');
    const batch = http.expectOne(`${USERS_URL}/3/batch`);
    expect(batch.request.body).toEqual({
      operation: 'give',
      resources: [
        { pokemonId: 3, shiny: false, level: 5, quantity: 1 },
        { pokemonId: 3, shiny: false, level: 5, quantity: 1, nickname: 'Big' },
      ],
    });
    batch.flush({
      resources: batch.request.body.resources.map((r: object) => ({ ...r, applied: 1 })),
    });
    await vi.waitFor(() => expect(toasts.toasts().at(-1)?.message).toBe('Batch sent to brock'));
    expect(find('[data-give]')).not.toBeNull();
    expect(element.querySelector('[data-line]')).toBeNull();
    expect(find<HTMLButtonElement>('[data-open-batch]').disabled).toBe(true);
  });

  it('gives it holding an item, only one and not one the account has', async () => {
    const { http, find, click, pick, type, settle, toasts } = await setup();
    const owned = async (objects: string[]) => {
      http.expectOne(`${USERS_URL}/3/items`).flush({ objects });
      await settle();
    };
    await pick('[data-species]', '#001 Bulbasaur');
    const quantity = 'app-quantity-stepper input';
    await type(quantity, '3');

    await click('[data-pick-item]');
    await owned(['leftovers']);
    expect(find<HTMLButtonElement>('[data-tile="item:leftovers"]').disabled).toBe(true);
    await click('[data-filter="berries"]');
    await click('[data-tile="item:sitrus-berry"]');
    await click('[data-resource-picker] [data-add]');
    expect(find('[data-item-name]').textContent).toBe('Sitrus Berry');
    expect(find<HTMLInputElement>(quantity).value).toBe('3');

    await click('[data-pick-item]');
    await owned(['leftovers']);
    await click('[data-tile="item:life-orb"]');
    await click('[data-resource-picker] [data-add]');
    expect(find<HTMLInputElement>(quantity).value).toBe('1');
    await click('[data-give]');
    const given = http.expectOne(`${USERS_URL}/3/pokemon`);
    expect(given.request.body).toEqual({
      pokemonId: 1,
      shiny: false,
      level: 5,
      quantity: 1,
      heldItem: 'life-orb',
    });
    given.flush(null, { status: 201, statusText: 'Created' });
    await settle();
    await owned(['leftovers', 'life-orb']);
    // It is theirs now, so it cannot be given again
    expect(find('[data-item-owned]')).not.toBeNull();
    expect(find<HTMLButtonElement>('[data-give]').disabled).toBe(true);

    await click('[data-add-to-batch]');
    await click('[data-open-batch]');
    expect(find('[data-line]').textContent).toContain('Bulbasaur holding Life Orb');
    await click('[data-confirm]');
    const batch = http.expectOne(`${USERS_URL}/3/batch`);
    const [line] = batch.request.body.resources;
    expect(line.heldItem).toBe('life-orb');
    batch.flush({ resources: [{ ...line, applied: 1, heldItemSkipped: true }] });
    await vi.waitFor(() =>
      expect(toasts.toasts().at(-1)?.message).toBe(
        'Batch sent to brock. Without their item, which the account already had: ' +
          'Bulbasaur (lv. 5) holding Life Orb',
      ),
    );

    await click('[data-remove-item]');
    expect(find('[data-item-owned]')).toBeNull();
    expect(find<HTMLInputElement>(quantity).value).toBe('3');
  });

  it('closes the batch when it is saved, deleted or left without Pokémon', async () => {
    const { element, click, pick } = await setup();
    const isOpen = () => !!element.querySelector('app-confirm-dialog');
    await pick('[data-species]', '#003 Venusaur');

    await click('[data-add-to-batch]');
    await click('[data-open-batch]');
    await click('[data-take-out]');
    expect(isOpen()).toBe(false);

    await click('[data-add-to-batch]');
    expect(isOpen()).toBe(false);
    await click('[data-open-batch]');
    await click('[data-clear]');
    expect(isOpen()).toBe(false);

    await click('[data-add-to-batch]');
    await click('[data-open-batch]');
    await click('[data-save-set]');
    expect(isOpen()).toBe(false);
    expect(element.querySelector('app-set-modal')).not.toBeNull();
  });
});
