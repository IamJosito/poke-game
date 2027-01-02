import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { loadHeldItems } from '../../../catalog/held-items';
import { PokemonCopy } from '../../../models/capture.model';
import { COPIES_URL } from '../../../services/capture.service';
import { ToastService } from '../../../shared/Toast/toast.service';
import { CaptureStore } from '../../../store/capture.store';
import { flushHeldItems, TRIO } from '../../../testing/held-items';
import { snapshotHtml } from '../../../testing/html';
import { settle } from '../../../testing/inventory';
import { storeSession } from '../../../testing/session';
import { HeldItemCardComponent } from './held-item-card';

describe('HeldItemCardComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  const HOLDERS: PokemonCopy[] = [
    { ...TRIO[0], heldItem: 'fire-gem' },
    { ...TRIO[1], heldItem: 'sitrus-berry' },
    { ...TRIO[2], heldItem: 'leftovers' },
  ];
  const BAG = { 'sitrus-berry': 2, 'oran-berry': 3, magnet: 1 };

  /** The card of the first copy */
  async function setup(copies: PokemonCopy[] = HOLDERS, bag: Record<string, number> = BAG) {
    storeSession();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    await loadHeldItems();
    const http = TestBed.inject(HttpTestingController);
    const captures = TestBed.inject(CaptureStore);
    const fixture = TestBed.createComponent(HeldItemCardComponent);
    fixture.componentRef.setInput('copy', copies[0]);
    TestBed.tick();
    flushHeldItems(http, copies, bag);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const find = <T extends HTMLElement = HTMLButtonElement>(selector: string) =>
      element.querySelector<T>(selector)!;
    const text = (selector: string) => find(selector)?.textContent?.replace(/\s+/g, ' ').trim();
    const click = async (selector: string) => {
      find(selector).click();
      await fixture.whenStable();
    };
    /** Answers a change, and what is asked for after it */
    const answer = async (after: PokemonCopy[], left: Record<string, number>) => {
      const request = http.expectOne(`${COPIES_URL}/${copies[0].id}/held-item`);
      request.flush(after[0]);
      await settle();
      flushHeldItems(http, after, left);
      await settle();
      fixture.componentRef.setInput('copy', captures.copies()[0]);
      await fixture.whenStable();
      return request.request.body;
    };
    const items = () =>
      [...element.querySelectorAll('[data-item]')].map((item) => item.getAttribute('data-item'));
    const toasts = () =>
      TestBed.inject(ToastService)
        .toasts()
        .map(({ ok, message }) => [ok, message]);
    return { fixture, http, element, find, text, click, answer, items, toasts };
  }

  it('says what it holds, and takes it off', async () => {
    const { element, find, text, answer, toasts } = await setup();
    expect(text('[data-held]')).toBe('Fire GemGem');
    expect(snapshotHtml(element)).toMatchSnapshot();

    find('[data-take-off]').click();
    const after = [{ ...TRIO[0], heldItem: null }, HOLDERS[1], HOLDERS[2]];
    expect(await answer(after, { ...BAG, 'fire-gem': 1 })).toEqual({ itemId: null });

    expect(text('[data-no-item]')).toBe('No item');
    expect(find('[data-take-off]').disabled).toBe(true);
    expect(toasts()).toEqual([[true, 'Fire Gem goes back to the Bag.']]);
  });

  it('chooses among the items and berries, and says who loses them', async () => {
    const { find, text, click, answer, items, toasts } = await setup();
    await click('[data-choose-item]');

    // The berries first
    expect(items().slice(0, 2).sort()).toEqual(['oran-berry', 'sitrus-berry']);
    expect(items()).toHaveLength(5);
    expect(find('[data-item="fire-gem"]').disabled).toBe(true);
    expect(text('[data-item="fire-gem"] [data-reason]')).toBe('Already holds it');
    expect(find('[data-item="sitrus-berry"]').disabled).toBe(true);
    expect(text('[data-item="sitrus-berry"] [data-reason]')).toBe('In the team');
    expect(text('[data-item="oran-berry"] [data-item-quantity]')).toBe('×3');
    expect(find('app-item-picker [data-equip]').disabled).toBe(true);

    await click('[data-item="leftovers"]');
    expect(text('app-hold-summary')).toBe(
      'Leftovers goes from Venusaur to Bulbasaur. Its Fire Gem goes back to the Bag.',
    );
    expect(snapshotHtml(find('app-item-picker'))).toMatchSnapshot();

    find('app-item-picker [data-equip]').click();
    const after = [{ ...TRIO[0], heldItem: 'leftovers' }, HOLDERS[1], TRIO[2]];
    expect(await answer(after, { ...BAG, 'fire-gem': 1 })).toEqual({ itemId: 'leftovers' });
    expect(find('app-item-picker')).toBeNull();
    expect(text('[data-held]')).toBe('LeftoversRare');
    expect(toasts()).toEqual([[true, 'Bulbasaur holds Leftovers.']]);
  });

  it('does not offer the global items, which count without being held', async () => {
    const { click, items } = await setup(HOLDERS, { ...BAG, 'lucky-egg': 1, 'amulet-coin': 1 });
    await click('[data-choose-item]');

    expect(items()).toHaveLength(5);
    expect(items()).not.toContain('lucky-egg');
    expect(items()).not.toContain('amulet-coin');
  });

  it('filters by family and searches by name in all of them', async () => {
    const { fixture, find, click, items } = await setup();
    await click('[data-choose-item]');

    await click('[data-filter="berries"]');
    expect(items()).toHaveLength(2);
    await click('[data-filter="gems"]');
    expect(items()).toEqual(['fire-gem']);

    const field = find<HTMLInputElement>('[data-search]');
    const search = async (value: string) => {
      field.value = value;
      field.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    await search('LEFT');
    expect(items()).toEqual(['leftovers']);
    await search('zzz');
    expect(find('[data-none]').textContent).toContain('You have no item like that.');
    // A filter leaves the search
    await click('[data-filter="boosters"]');
    expect(items()).toEqual(['magnet']);
  });

  it('keeps the list open with the reason when the server refuses', async () => {
    const { fixture, http, find, text, click } = await setup();
    await click('[data-choose-item]');
    await click('[data-item="magnet"]');

    find('app-item-picker [data-equip]').click();
    http
      .expectOne(`${COPIES_URL}/1/held-item`)
      .flush({ error: '', code: 'ITEM_NOT_OWNED' }, { status: 409, statusText: 'Conflict' });
    await settle();
    flushHeldItems(http, HOLDERS, { 'oran-berry': 3 });
    await fixture.whenStable();

    expect(text('app-item-picker [role="alert"]')).toBe('You no longer have that item.');
    expect(find('[data-item="magnet"]')).toBeNull();
  });

  it('changes nothing of a reserved Pokémon, and says why', async () => {
    const { find, text } = await setup([{ ...HOLDERS[0], reserved: true }]);

    expect(find('[data-choose-item]').disabled).toBe(true);
    expect(find('[data-take-off]').disabled).toBe(true);
    expect(text('[data-note]')).toContain('waits for the answer of a friend');
  });
});
