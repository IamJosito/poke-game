import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { AdminUser } from '../../models/admin.model';
import { ADMIN_URL } from '../../services/admin.service';
import { AUTH_URL } from '../../services/auth.service';
import { CAPTURES_URL } from '../../services/capture.service';
import { FIRST_GENERATION_URL } from '../../services/pokemon.service';
import { SessionStorageService } from '../../services/session-storage.service';
import { ToastService } from '../../shared/Toast/toast.service';
import { snapshotHtml } from '../../testing/html';
import { pokemonListResponse } from '../../testing/pokemon';
import { OAK_ADMIN_SESSION, storeSession } from '../../testing/session';
import { AdminResourcesComponent } from './admin-resources';

const USERS_URL = `${ADMIN_URL}/users`;
const OAK: AdminUser = { id: 7, username: 'oak', role: 'ADMIN' };
const ELM: AdminUser = { id: 8, username: 'elm', role: 'ADMIN' };
const MISTY: AdminUser = { id: 2, username: 'misty', role: 'TESTER' };
const BROCK: AdminUser = { id: 3, username: 'brock', role: 'USER' };

describe('AdminResourcesComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  async function setup(query: Record<string, string> = {}) {
    storeSession(OAK_ADMIN_SESSION);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(query) } },
        },
      ],
    });
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AdminResourcesComponent);
    const element = fixture.nativeElement as HTMLElement;
    const toasts = TestBed.inject(ToastService);
    const settle = async () => {
      await fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve));
      await fixture.whenStable();
    };
    /** Answers what the stores ask for on their own, which the tests do not look at */
    const background = () => {
      TestBed.tick();
      http.match(`${AUTH_URL}/me`).forEach((request) => request.flush(OAK_ADMIN_SESSION.user));
      http.match(CAPTURES_URL).forEach((request) => request.flush({ captures: [] }));
      http.match('/api/wallet').forEach((request) => request.flush({}));
    };
    TestBed.tick();
    http
      .expectOne(FIRST_GENERATION_URL)
      .flush(pokemonListResponse('bulbasaur', 'ivysaur', 'venusaur'));
    const accounts = http.expectOne((request) => request.url === USERS_URL);
    expect(accounts.request.params.toString()).toBe('query=&offset=0&limit=50');
    accounts.flush({ users: [OAK, ELM, MISTY, BROCK], total: 4 });
    background();
    await settle();

    const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
      element.querySelector<T>(selector)!;
    const click = async (selector: string) => {
      find(selector).click();
      await settle();
    };
    /** Types in a selector and picks the option with that text */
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
    /** Types a quantity in the section of a kind */
    const typeQuantity = async (kind: string, value: string) => {
      const field = find<HTMLInputElement>(`[data-kind="${kind}"] [data-quantity]`);
      field.value = value;
      field.dispatchEvent(new Event('change'));
      await settle();
      return field.value;
    };
    const lastToast = () => toasts.toasts().at(-1);
    return {
      fixture,
      element,
      http,
      find,
      click,
      pick,
      typeQuantity,
      settle,
      lastToast,
      background,
    };
  }

  it('manages the own account and those of USER and TESTER, never another admin', async () => {
    const { element, find, click } = await setup();

    expect(find<HTMLInputElement>('[data-account] input').value).toBe('oak (you)');
    await click('[data-account] input');
    const options = [...element.querySelectorAll('[data-account] [role="option"]')].map((option) =>
      option.textContent?.trim(),
    );
    expect(options).toEqual(['oak (you)', 'misty', 'brock']);
    expect(find('[data-always-shiny]')).not.toBeNull();
    expect(element.querySelector('[data-reset]')).toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('gives a ball and says how many were really added', async () => {
    const { http, click, pick, typeQuantity, lastToast, background } = await setup();
    await pick('[data-kind="ball"] [data-item-select]', 'Master Ball');
    expect(await typeQuantity('ball', '200')).toBe('200');

    await click('[data-kind="ball"] [data-give]');
    const give = http.expectOne(`${USERS_URL}/7/items`);
    expect(give.request.body).toEqual({ itemId: 'master-ball', quantity: 200, operation: 'give' });
    give.flush({ applied: 3, total: 999, max: 999 });
    await vi.waitFor(() => expect(lastToast()?.message).toBeDefined());
    expect(lastToast()).toMatchObject({
      ok: true,
      message: '3 of 200 Master Ball added: the maximum of 999 was reached',
    });
    // The own account changed: what the app shows of it is asked for again
    expect(http.match(`${AUTH_URL}/me`)).toHaveLength(1);
    background();

    await click('[data-kind="ball"] [data-give]');
    http.expectOne(`${USERS_URL}/7/items`).flush({ applied: 0, total: 999, max: 999 });
    await vi.waitFor(() =>
      expect(lastToast()).toMatchObject({
        ok: false,
        message: 'oak already has the maximum of 999 Master Ball: nothing was added',
      }),
    );
  });

  it('gives and takes berries and money within their limits', async () => {
    const { element, http, find, click, pick, typeQuantity, lastToast } = await setup({
      user: '3',
    });

    // Every section is on the same screen, the wallet first
    expect(
      [...element.querySelectorAll('[data-kind]')].map((section) =>
        section.getAttribute('data-kind'),
      ),
    ).toEqual(['pokedollars', 'shinyTokens', 'ball', 'berry', 'material', 'recipe']);
    expect(find<HTMLButtonElement>('[data-kind="berry"] [data-give]').disabled).toBe(true);
    expect(find('[data-kind="pokedollars"] app-preview-slot')).toBeNull();
    await pick('[data-kind="berry"] [data-item-select]', 'Cheri Berry');
    expect(find('[data-kind="berry"] app-preview-slot img').getAttribute('src')).toContain(
      'cheri-berry.png',
    );
    expect(find('[data-kind="ball"] app-preview-slot img')).toBeNull();
    expect(await typeQuantity('berry', '5000')).toBe('999');
    expect(await typeQuantity('berry', 'abc')).toBe('1');
    await click('[data-kind="berry"] [data-remove]');
    http.expectOne(`${USERS_URL}/3/items`).flush({ applied: 1, total: 4, max: 999 });
    await vi.waitFor(() =>
      expect(lastToast()?.message).toBe('1 Cheri Berry taken from brock: they now have 4'),
    );

    expect(await typeQuantity('pokedollars', '2000000')).toBe('999999');
    await click('[data-kind="pokedollars"] [data-give]');
    const money = http.expectOne(`${USERS_URL}/3/money`);
    expect(money.request.body).toEqual({
      currency: 'pokedollars',
      quantity: 999999,
      operation: 'give',
    });
    money.flush({ applied: 999999, total: 999999, max: 999999 });
    await vi.waitFor(() =>
      expect(lastToast()?.message).toBe('999999 Pokédollars added to brock: they now have 999999'),
    );

    expect(await typeQuantity('shinyTokens', '5000')).toBe('999');
    await click('[data-kind="shinyTokens"] [data-remove]');
    http.expectOne(`${USERS_URL}/3/money`).flush({ applied: 0, total: 0, max: 999 });
    await vi.waitFor(() =>
      expect(lastToast()).toMatchObject({
        ok: false,
        message: 'brock has no Shiny Tokens: nothing was taken',
      }),
    );
    // Another account changed: nothing of the own one is asked for
    http.expectNone(`${AUTH_URL}/me`);
  });

  it('adds a shiny pokemon to a box, once for a legendary', async () => {
    const { http, find, click, pick, lastToast } = await setup({ user: '2' });

    await pick('[data-pokemon-select]', '#003 Venusaur');
    const preview = () => find('app-card:nth-of-type(3) app-preview-slot img');
    expect(preview().getAttribute('src')).toContain('/sprites/pokemon/3.png');
    await click('[data-shiny]');
    expect(preview().getAttribute('src')).toContain('/sprites/pokemon/shiny/3.png');

    await click('[data-add-pokemon]');
    const add = http.expectOne(`${USERS_URL}/2/pokemon`);
    expect(add.request.body).toEqual({ pokemonId: 3, shiny: true });
    add.flush(null, { status: 201, statusText: 'Created' });
    await vi.waitFor(() =>
      expect(lastToast()?.message).toBe('#003 Venusaur ✨ added to the Box of misty'),
    );

    await click('[data-add-pokemon]');
    http
      .expectOne(`${USERS_URL}/2/pokemon`)
      .flush({ code: 'ALREADY_OWNED' }, { status: 409, statusText: 'Conflict' });
    await vi.waitFor(() =>
      expect(lastToast()).toMatchObject({
        ok: false,
        message: 'misty already has #003 Venusaur ✨: only one can be kept',
      }),
    );
  });

  it('says when the account turned out to be an admin', async () => {
    const { http, click, pick, lastToast } = await setup({ user: '2' });
    await pick('[data-kind="ball"] [data-item-select]', 'Poké Ball');

    await click('[data-kind="ball"] [data-give]');
    http
      .expectOne(`${USERS_URL}/2/items`)
      .flush({ code: 'TARGET_IS_ADMIN' }, { status: 409, statusText: 'Conflict' });
    await vi.waitFor(() =>
      expect(lastToast()).toMatchObject({
        ok: false,
        message: 'misty is an admin: their role cannot be changed',
      }),
    );

    await click('[data-kind="ball"] [data-give]');
    http.expectOne(`${USERS_URL}/2/items`).flush(null, { status: 500, statusText: 'Server Error' });
    await vi.waitFor(() =>
      expect(lastToast()?.message).toBe('Could not change the account of misty'),
    );
  });

  it('resets another account after the modal says yes', async () => {
    const { element, http, find, click, pick, lastToast } = await setup();
    await pick('[data-account]', 'brock');
    expect(element.querySelector('[data-always-shiny]')).toBeNull();

    await click('[data-reset]');
    expect(find('dialog').textContent).toContain('The progress of brock is reset');
    await click('dialog .card-button--ghost');
    expect(element.querySelector('dialog')).toBeNull();

    await click('[data-reset]');
    [...element.querySelectorAll<HTMLElement>('dialog button')].at(-1)!.click();
    const reset = http.expectOne(`${USERS_URL}/3/reset`);
    reset.flush(null, { status: 204, statusText: 'No Content' });
    await vi.waitFor(() => expect(lastToast()?.message).toBe('The account of brock was reset'));
  });

  it('turns always shiny on and unlocks or locks everything on the own account', async () => {
    const { element, http, find, click, lastToast, background } = await setup();
    const session = TestBed.inject(SessionStorageService);

    await click('[data-always-shiny]');
    const shiny = http.expectOne(`${ADMIN_URL}/me/always-shiny`);
    expect(shiny.request.body).toEqual({ enabled: true });
    shiny.flush(null, { status: 204, statusText: 'No Content' });
    await vi.waitFor(() => expect(session.user()?.alwaysShiny).toBe(true));
    expect(lastToast()?.message).toBe('Every Pokémon you meet will now be shiny');
    background();

    await click('[data-always-shiny]');
    http
      .expectOne(`${ADMIN_URL}/me/always-shiny`)
      .flush(null, { status: 500, statusText: 'Server Error' });
    await vi.waitFor(() =>
      expect(find<HTMLInputElement>('[data-always-shiny]').checked).toBe(true),
    );

    await click('[data-unlock-all]');
    http
      .expectOne(`${ADMIN_URL}/me/unlock-all`)
      .flush(null, { status: 204, statusText: 'No Content' });
    await vi.waitFor(() => expect(lastToast()?.message).toBe('Everything is unlocked'));
    background();

    await click('[data-lock-all]');
    const dialog = find('dialog');
    expect(dialog.querySelector('.justify-center')).not.toBeNull();
    expect(snapshotHtml(dialog)).toMatchSnapshot();
    [...element.querySelectorAll<HTMLElement>('dialog button')].at(-1)!.click();
    http
      .expectOne(`${ADMIN_URL}/me/lock-all`)
      .flush(null, { status: 204, statusText: 'No Content' });
    await vi.waitFor(() => expect(lastToast()?.message).toBe('Everything is locked again'));
  });

  it('lets the accounts be asked for again when they fail', async () => {
    storeSession(OAK_ADMIN_SESSION);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AdminResourcesComponent);
    TestBed.tick();
    http.match(`${AUTH_URL}/me`);
    http.match(CAPTURES_URL).forEach((request) => request.flush({ captures: [] }));
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse('bulbasaur'));
    http
      .expectOne((request) => request.url === USERS_URL)
      .flush(null, { status: 500, statusText: 'Server Error' });
    await vi.waitFor(async () => {
      await fixture.whenStable();
      expect(fixture.nativeElement.querySelector('[data-accounts-error]')).not.toBeNull();
    });

    fixture.nativeElement.querySelector('[data-accounts-error] button').click();
    http.expectOne((request) => request.url === USERS_URL).flush({ users: [OAK, BROCK], total: 2 });
    await vi.waitFor(async () => {
      await fixture.whenStable();
      expect(fixture.nativeElement.querySelector('[data-accounts-error]')).toBeNull();
    });
  });
  it('gives materials and takes recipes of the Workshop', async () => {
    const { find, pick, click, http, lastToast, background } = await setup();

    await pick('[data-kind="material"] [data-item-select]', 'Copper');
    expect(find('[data-kind="material"] img').getAttribute('src')).toBe('/assets/items/copper.png');
    await click('[data-kind="material"] [data-give]');
    const material = http.expectOne(`${USERS_URL}/7/items`);
    expect(material.request.body).toEqual({ itemId: 'copper', quantity: 1, operation: 'give' });
    material.flush({ applied: 1, total: 1, max: 999 });
    await vi.waitFor(() => expect(lastToast()?.message).toContain('Copper'));
    background();

    await pick('[data-kind="recipe"] [data-item-select]', 'Great Ball Recipe');
    await click('[data-kind="recipe"] [data-remove]');
    const recipe = http.expectOne(`${USERS_URL}/7/items`);
    expect(recipe.request.body.itemId).toBe('recipe-great-ball');
    recipe.flush({ applied: 1, total: 0, max: 999 });
    await vi.waitFor(() => expect(lastToast()?.message).toContain('Great Ball Recipe'));
    background();
  });
});
