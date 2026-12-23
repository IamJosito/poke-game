import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { loadHeldItems } from '../../catalog/held-items';
import { provideRouter } from '@angular/router';
import { AdminHistoryEntry } from '../../models/admin.model';
import { ADMIN_URL } from '../../services/admin.service';
import { AUTH_URL } from '../../services/auth.service';
import { FIRST_GENERATION_URL } from '../../services/pokemon.service';
import { snapshotHtml } from '../../testing/html';
import { pokemonListResponse } from '../../testing/pokemon';
import { OAK_ADMIN_SESSION, storeSession } from '../../testing/session';
import { SEARCH_DELAY_MS } from '../Users/admin-users';
import { AdminHistoryComponent } from './admin-history';

const HISTORY_URL = `${ADMIN_URL}/history`;

const base = { createdAt: '2026-12-08T10:15:00Z', adminName: 'oak', targetName: 'ash' };
const ENTRIES: AdminHistoryEntry[] = [
  { id: 9, ...base, action: 'ROLE_CHANGED', role: 'TESTER' },
  { id: 8, ...base, action: 'ITEM_GIVEN', itemId: 'master-ball', quantity: 3 },
  { id: 7, ...base, action: 'ITEM_REMOVED', itemId: 'oran-berry', quantity: 2 },
  { id: 6, ...base, action: 'MONEY_GIVEN', currency: 'pokedollars', quantity: 500 },
  { id: 5, ...base, action: 'MONEY_REMOVED', currency: 'shinyTokens', quantity: 1 },
  {
    id: 12,
    ...base,
    action: 'BATCH_GIVEN',
    resources: [
      { itemId: 'great-ball', quantity: 10 },
      { pokemonId: 2, shiny: true, quantity: 3 },
    ],
  },
  {
    id: 11,
    ...base,
    action: 'BATCH_REMOVED',
    resources: [{ currency: 'pokedollars', quantity: 5 }],
  },
  { id: 4, ...base, action: 'POKEMON_ADDED', pokemonId: 2, shiny: true },
  { id: 3, ...base, action: 'POKEMON_ADDED', pokemonId: 150, shiny: false },
  { id: 2, ...base, targetName: 'oak', action: 'ALWAYS_SHINY_CHANGED', enabled: true },
  { id: 1, ...base, targetName: 'oak', action: 'ALWAYS_SHINY_CHANGED', enabled: false },
  {
    id: 13,
    ...base,
    targetName: null,
    action: 'PRICE_CHANGED',
    kind: 'ball',
    itemId: 'great-ball',
    priceType: 'buy',
    from: 600,
    to: 750,
  },
  {
    id: 14,
    ...base,
    targetName: null,
    action: 'PRICE_CHANGED',
    kind: 'pickaxe',
    itemId: 'iron',
    priceType: 'sell',
    from: null,
    to: 0,
  },
];

describe('AdminHistoryComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.useRealTimers();
  });

  async function setup() {
    // The names of the items to hold
    await loadHeldItems();
    storeSession(OAK_ADMIN_SESSION);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AdminHistoryComponent);
    TestBed.tick();
    http.match(`${AUTH_URL}/me`);
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse('bulbasaur', 'ivysaur'));
    const element = fixture.nativeElement as HTMLElement;
    const settle = async () => {
      await fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve));
      await fixture.whenStable();
    };
    const page = () => http.expectOne((request) => request.url === HISTORY_URL);
    const lines = () =>
      [...element.querySelectorAll('[data-entry] b')].map((line) => line.textContent?.trim());
    return { fixture, element, http, settle, page, lines };
  }

  it('lists the changes, newest first, and pages with “See more”', async () => {
    const { element, settle, page, lines } = await setup();

    const first = page();
    expect(first.request.params.toString()).toBe('admin=&target=&limit=20');
    first.flush({ entries: ENTRIES, nextBefore: 1 });
    await settle();
    expect(lines()).toMatchSnapshot();
    expect(element.querySelector('[data-entry] time')?.getAttribute('datetime')).toBe(
      base.createdAt,
    );
    // The time depends on the time zone of the machine
    expect(snapshotHtml(element).replace(/(<time[^>]*>).*?(<\/time>)/g, '$1…$2')).toMatchSnapshot();

    element.querySelector<HTMLButtonElement>('[data-load-more]')!.click();
    const next = page();
    expect(next.request.params.get('before')).toBe('1');
    next.flush({
      entries: [
        { id: 0, ...base, action: 'UNLOCKED_ALL', targetName: 'oak' },
        { id: -1, ...base, action: 'RESET_ALL' },
      ],
      nextBefore: null,
    });
    await settle();
    expect(lines().slice(-2)).toEqual([
      'oak unlocked everything on their account',
      'oak reset the account of ash',
    ]);
    expect(element.querySelector('[data-load-more]')).toBeNull();
  });

  it('filters by the names of the admin and of the account', async () => {
    const { element, settle, page, lines } = await setup();
    page().flush({ entries: ENTRIES, nextBefore: null });
    await settle();
    vi.useFakeTimers();

    const admin = element.querySelector<HTMLInputElement>('[data-filter-admin]')!;
    admin.value = ' elm ';
    admin.dispatchEvent(new Event('input'));
    const target = element.querySelector<HTMLInputElement>('[data-filter-target]')!;
    target.value = 'misty';
    target.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(SEARCH_DELAY_MS);
    vi.useRealTimers();

    const filtered = page();
    expect(filtered.request.params.toString()).toBe('admin=elm&target=misty&limit=20');
    filtered.flush({ entries: [], nextBefore: null });
    await settle();
    expect(lines()).toEqual([]);
    expect(element.querySelector('[data-no-entries]')?.textContent?.trim()).toBe(
      'No changes with those names.',
    );
  });

  it('lets the history be asked for again when it fails', async () => {
    const { element, settle, page } = await setup();
    page().flush(null, { status: 500, statusText: 'Server Error' });
    await settle();
    expect(element.querySelector('[data-history-error]')).not.toBeNull();

    element.querySelector<HTMLButtonElement>('[data-load-more]')!.click();
    page().flush({ entries: ENTRIES.slice(0, 1), nextBefore: null });
    await settle();
    expect(element.querySelector('[data-history-error]')).toBeNull();
    expect(element.querySelectorAll('[data-entry]')).toHaveLength(1);
  });
});
