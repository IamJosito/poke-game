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
import { AdminStore } from '../../store/admin.store';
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

  async function setup(
    query: Record<string, string> = {},
    before?: () => void,
    owned: string[] = [],
  ) {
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
    before?.();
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
      http
        .match((request) => request.url.endsWith('/items'))
        .forEach((request) => request.flush({ objects: owned }));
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
    // The last batches are asked for once the accounts are here
    http.expectOne(`${ADMIN_URL}/batches`).flush({ batches: [] });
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
    /** Opens the selector and adds what those tiles show, choosing each filter first */
    const addToBatch = async (...chosen: (readonly [filter: string, tile: string])[]) => {
      find('[data-add-resources]').click();
      background();
      await settle();
      for (const [filter, tile] of chosen) {
        await click(`[data-filter="${filter}"]`);
        await click(`[data-tile="${tile}"]`);
      }
      await click('[data-add]');
    };
    const quantity = (key: string) =>
      find<HTMLInputElement>(`[data-line="${key}"] [data-quantity]`).value;
    /** Opens the review and says yes */
    const send = async () => {
      await click('[data-review]');
      await click('dialog [data-confirm]');
    };
    const lastToast = () => toasts.toasts().at(-1);
    return {
      fixture,
      element,
      http,
      find,
      click,
      pick,
      addToBatch,
      quantity,
      send,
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

  it('builds a batch with the selector and changes its quantities', async () => {
    const { element, find, click, addToBatch, quantity, settle } = await setup();
    expect(element.querySelector('[data-empty-batch]')).not.toBeNull();
    expect(find<HTMLButtonElement>('[data-review]').disabled).toBe(true);

    await addToBatch(['balls', 'item:great-ball'], ['coins', 'currency:shinyTokens']);
    expect(quantity('item:great-ball')).toBe('10');
    await click('[data-line="item:great-ball"] [data-step="100"]');
    await click('[data-line="item:great-ball"] [data-step="10"]');
    await click('[data-line="item:great-ball"] [data-step="-100"]');
    expect(quantity('item:great-ball')).toBe('20');
    await click('[data-line="item:great-ball"] [data-step="-100"]');
    expect(quantity('item:great-ball')).toBe('1');

    for (const [typed, kept] of [
      ['5000', '999'],
      ['abc', '1'],
    ]) {
      const field = find<HTMLInputElement>('[data-line="currency:shinyTokens"] [data-quantity]');
      field.value = typed;
      field.dispatchEvent(new Event('change'));
      await settle();
      expect(field.value).toBe(kept);
    }

    // Adding it again keeps the quantity it had
    await addToBatch(['balls', 'item:great-ball'], ['coins', 'currency:pokedollars']);
    expect(element.querySelectorAll('[data-line]')).toHaveLength(3);
    expect(quantity('item:great-ball')).toBe('1');
    expect(snapshotHtml(element)).toMatchSnapshot();

    await click('[data-line="item:great-ball"] [data-take-out]');
    expect(element.querySelectorAll('[data-line]')).toHaveLength(2);
    await click('[data-clear]');
    expect(element.querySelector('[data-empty-batch]')).not.toBeNull();
  });

  it('closes the selector without touching the batch', async () => {
    const { element, click } = await setup();
    await click('[data-add-resources]');
    await click('[data-resource-picker] [data-cancel]');
    expect(element.querySelector('[data-resource-picker]')).toBeNull();
    expect(element.querySelector('[data-empty-batch]')).not.toBeNull();
  });

  it('sends the whole batch in one request after the review', async () => {
    const { element, http, find, click, addToBatch, send, lastToast, settle } = await setup({
      user: '3',
    });
    await addToBatch(['balls', 'item:great-ball'], ['coins', 'currency:pokedollars']);

    await click('[data-review]');
    expect(find('[data-review-target]').textContent!.trim()).toBe('brock');
    expect(find('[data-review-mode]').textContent!.trim()).toBe('Give');
    expect(find('[data-review-line="item:great-ball"]').textContent).toContain('×10');
    await click('dialog .pg-lt');
    expect(element.querySelector('dialog')).toBeNull();

    await send();
    const batch = http.expectOne(`${USERS_URL}/3/batch`);
    expect(batch.request.body).toEqual({
      operation: 'give',
      resources: [
        { itemId: 'great-ball', quantity: 10 },
        { currency: 'pokedollars', quantity: 10 },
      ],
    });
    batch.flush({
      resources: [
        { itemId: 'great-ball', quantity: 10, applied: 4 },
        { currency: 'pokedollars', quantity: 10, applied: 10 },
      ],
    });
    await vi.waitFor(() =>
      expect(lastToast()).toMatchObject({
        ok: true,
        message: 'Batch sent to brock. Not all of it: Great Ball 4/10',
      }),
    );
    http.expectOne(`${ADMIN_URL}/batches`).flush({
      batches: [
        {
          targetId: 3,
          targetName: 'brock',
          operation: 'give',
          resourceCount: 2,
          createdAt: '2026-12-01T10:00:00Z',
        },
      ],
    });
    await settle();
    expect(find('[data-sent]').textContent).toContain('brock');
    expect(find('[data-sent]').textContent).toContain('Resources: 2');
    expect(element.querySelector('[data-empty-batch]')).not.toBeNull();
    // Another account changed: nothing of the own one is asked for
    http.expectNone(`${AUTH_URL}/me`);
  });

  it('takes from the own account, and keeps a batch that changed nothing', async () => {
    const { element, http, click, addToBatch, send, lastToast, background } = await setup();
    await addToBatch(['coins', 'currency:pokedollars']);
    await click('[data-mode="remove"]');

    await send();
    const nothing = http.expectOne(`${USERS_URL}/7/batch`);
    expect(nothing.request.body.operation).toBe('remove');
    nothing.flush({ resources: [{ currency: 'pokedollars', quantity: 10, applied: 0 }] });
    await vi.waitFor(() =>
      expect(lastToast()?.message).toBe('Nothing changed on the account of oak'),
    );
    expect(element.querySelector('[data-line]')).not.toBeNull();
    background();

    await send();
    http
      .expectOne(`${USERS_URL}/7/batch`)
      .flush({ resources: [{ currency: 'pokedollars', quantity: 10, applied: 10 }] });
    await vi.waitFor(() => expect(lastToast()?.message).toBe('Batch taken from oak'));
    // The own account changed: what the app shows of it is asked for again
    expect(http.match(`${AUTH_URL}/me`)).toHaveLength(1);
    background();
    // The list of last batches is not worth a red notice
    http.expectOne(`${ADMIN_URL}/batches`).flush(null, { status: 500, statusText: 'Error' });
    expect(lastToast()?.message).toBe('Batch taken from oak');
  });

  it('says why a batch was refused, and keeps it', async () => {
    const { element, http, addToBatch, send, lastToast } = await setup({ user: '2' });
    await addToBatch(['balls', 'item:poke-ball']);

    for (const [body, status, message] of [
      [{ code: 'TARGET_IS_ADMIN' }, 409, 'misty is an admin: their role cannot be changed'],
      [null, 404, 'misty no longer exists'],
      [null, 500, 'Could not change the account of misty'],
    ] as const) {
      await send();
      http.expectOne(`${USERS_URL}/2/batch`).flush(body, { status, statusText: 'Error' });
      await vi.waitFor(() => expect(lastToast()?.message).toBe(message));
    }
    expect(element.querySelector('[data-line]')).not.toBeNull();
  });

  it('does not let more Pokémon than a batch takes be sent', async () => {
    const { element, find } = await setup({}, () =>
      TestBed.inject(AdminStore).loadIntoBatch(
        [1, 2, 3].map((pokemonId) => ({ pokemonId, level: 5, quantity: 999 })),
      ),
    );
    expect(element.querySelector('[data-too-many]')).not.toBeNull();
    expect(find<HTMLButtonElement>('[data-review]').disabled).toBe(true);
  });

  it('does not offer Pokémon in the selector of resources', async () => {
    const { element, click } = await setup();
    await click('[data-add-resources]');
    expect(element.querySelector('[data-filter="pokemon"]')).toBeNull();
    expect(element.querySelector('[data-filter="balls"]')).not.toBeNull();
  });

  it('resets another account after the modal says yes', async () => {
    const { element, http, find, click, pick, lastToast } = await setup();
    await pick('[data-account]', 'brock');
    expect(element.querySelector('[data-always-shiny]')).toBeNull();

    await click('[data-reset]');
    expect(find('dialog').textContent).toContain('The progress of brock is reset');
    await click('dialog .pg-lt');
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
    await vi.waitFor(() => expect(lastToast()?.ok).toBe(false));
    expect(find('[data-always-shiny]').getAttribute('aria-checked')).toBe(
      String(session.user()?.alwaysShiny),
    );

    await click('[data-unlock-all]');
    http
      .expectOne(`${ADMIN_URL}/me/unlock-all`)
      .flush(null, { status: 204, statusText: 'No Content' });
    await vi.waitFor(() => expect(lastToast()?.message).toBe('Everything is unlocked'));
    background();

    await click('[data-lock-all]');
    const dialog = find('dialog');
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
  it('saves the batch as a set, and editing it there leaves the batch as it was', async () => {
    const { element, http, find, click, addToBatch, quantity, settle, lastToast } = await setup();
    await addToBatch(['balls', 'item:poke-ball']);

    await click('[data-save-set]');
    await click('[data-set-modal] [data-step="100"]');
    const name = find<HTMLInputElement>('[data-set-name]');
    name.value = 'Balls';
    name.dispatchEvent(new Event('input'));
    await settle();
    await click('[data-set-modal] [data-save]');
    http
      .expectOne(`${ADMIN_URL}/sets`)
      .flush({ code: 'EMPTY_NAME' }, { status: 400, statusText: 'Bad Request' });
    await settle();
    expect(find('[data-set-error]').textContent).toContain('1 to 40');

    await click('[data-set-modal] [data-save]');
    const request = http.expectOne(`${ADMIN_URL}/sets`);
    expect(request.request.body.resources).toEqual([{ itemId: 'poke-ball', quantity: 110 }]);
    request.flush({ id: 1, ...request.request.body, iconUrl: '/api/set-icons/1' });
    await settle();

    expect(element.querySelector('[data-set-modal]')).toBeNull();
    expect(quantity('item:poke-ball')).toBe('10');
    expect(lastToast()?.message).toBe('Batch “Balls” saved');
  });

  it('starts with the batch of a saved set', async () => {
    const { quantity } = await setup({}, () =>
      TestBed.inject(AdminStore).loadIntoBatch([{ itemId: 'poke-ball', quantity: 7 }]),
    );

    expect(quantity('item:poke-ball')).toBe('7');
  });

  it('does not offer again an item the account has, but takes it away', async () => {
    const { find, click, addToBatch, background, settle } = await setup({}, undefined, [
      'leftovers',
    ]);
    const open = async () => {
      find('[data-add-resources]').click();
      background();
      await settle();
      await click('[data-filter="objects"]');
    };
    const leftovers = () => find<HTMLButtonElement>('[data-tile="item:leftovers"]');

    await open();
    expect(leftovers().disabled).toBe(true);
    await click('[data-cancel]');
    await click('[data-mode="remove"]');
    await open();
    expect(leftovers().disabled).toBe(false);
    await click('[data-cancel]');

    await addToBatch(['objects', 'item:leftovers']);
    const field = find<HTMLInputElement>('[data-line="item:leftovers"] [data-quantity]');
    expect([field.value, field.max]).toEqual(['1', '1']);
  });
});
