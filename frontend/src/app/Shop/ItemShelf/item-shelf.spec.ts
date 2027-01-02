import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { loadHeldItems } from '../../catalog/held-items';
import { PHONE_SCREEN } from '../../shared/phone-screen';
import { AuthStore } from '../../store/auth.store';
import { HeldItemStore } from '../../store/held-item.store';
import { snapshotHtml } from '../../testing/html';
import { CartStore } from '../cart.store';
import { ItemShelfComponent } from './item-shelf';
import { itemSummary } from './item-summary';

describe('ItemShelfComponent', () => {
  async function setup({ loggedIn = true, phone = false, owned = [] as string[] } = {}) {
    await loadHeldItems();
    const loaded = signal(true);
    const failed = signal(false);
    const auth = {
      isLoggedIn: signal(loggedIn),
      openLogin: vi.fn(),
      openRegister: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: PHONE_SCREEN, useValue: () => phone },
        { provide: AuthStore, useValue: auth },
        {
          provide: HeldItemStore,
          useValue: { loaded, failed, owned: signal(new Map(owned.map((id) => [id, {}]))) },
        },
      ],
    });
    const fixture = TestBed.createComponent(ItemShelfComponent);
    const pressed = vi.fn();
    fixture.componentInstance.pressed.subscribe(pressed);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
      element.querySelector<T>(selector)!;
    const click = async (selector: string) => {
      find(selector).click();
      await fixture.whenStable();
    };
    const shown = () =>
      [...element.querySelectorAll<HTMLElement>('[data-item]')].map(
        ({ dataset }) => dataset['item'],
      );
    return { fixture, element, find, click, shown, pressed, auth, loaded, failed };
  }

  it('sells every item with a price but the berries, what is owned at the end', async () => {
    const { shown, find, click, pressed } = await setup({ owned: ['charcoal', 'oran-berry'] });

    expect(shown()).toHaveLength(173);
    expect(shown()[0]).toBe('rare-candy');
    expect(shown()).not.toContain('leftovers');
    expect(shown()).not.toContain('rocky-helmet');
    expect(shown()).not.toContain('oran-berry');
    expect(shown().at(-1)).toBe('charcoal');
    expect(find<HTMLButtonElement>('[data-item="charcoal"] button').disabled).toBe(true);

    await click('[data-item="magnet"] button');
    expect(pressed).toHaveBeenCalledWith('magnet');
  });

  it('filters by family, with the rewards but without the rare ones', async () => {
    const { element, shown, click } = await setup();
    expect(
      [...element.querySelectorAll<HTMLElement>('[data-filter]')].map(
        ({ dataset }) => dataset['filter'],
      ),
    ).toEqual(['all', 'boosters', 'plates', 'incenses', 'gems', 'support', 'species', 'rewards']);

    await click('[data-filter="rewards"]');

    expect(shown()).toEqual(['lucky-egg', 'amulet-coin', 'everstone']);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('hides what is owned, and says when that is everything', async () => {
    const { shown, click, find } = await setup({
      owned: ['lucky-egg', 'amulet-coin', 'everstone'],
    });
    await click('[data-only-not-owned]');
    expect(shown()).toHaveLength(170);
    await click('[data-filter="rewards"]');
    expect(find('[data-all-owned]')).not.toBeNull();

    await click('[data-show-all]');
    expect(shown()).toHaveLength(3);
  });

  it('is shorter on phones, with a filter for what is not bought', async () => {
    const { element, find, click } = await setup({ phone: true, owned: ['everstone'] });
    TestBed.inject(CartStore).add('held-item', 'lucky-egg');
    await click('[data-filter="rewards"]');

    expect(find('[data-item="lucky-egg"] button').getAttribute('aria-pressed')).toBe('true');
    expect(find('[data-only-not-owned]').textContent!.trim()).toBe('Not bought');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('waits to know what the trainer has, unless it cannot be known', async () => {
    const { fixture, find, shown, loaded, failed } = await setup();
    loaded.set(false);
    await fixture.whenStable();
    expect(find('[data-loading]')).not.toBeNull();

    failed.set(true);
    await fixture.whenStable();
    expect(shown()).toHaveLength(173);
  });

  it.each([false, true])(
    'sells the Rare Candy by the unit, among all the objects (phone: %s)',
    async (phone) => {
      const { fixture, find, click, element } = await setup({ phone });
      const units = vi.fn();
      fixture.componentInstance.candies.subscribe(units);

      expect(find('[data-item="rare-candy"] [data-price]').textContent!.trim()).toBe('₽1,000');
      await click('[data-item="rare-candy"] [data-add]');
      expect(units).toHaveBeenCalledWith(1);
      TestBed.inject(CartStore).set('item', 'rare-candy', 3);
      await fixture.whenStable();

      expect(element.querySelector('[data-item="rare-candy"] app-quantity-stepper')).not.toBeNull();
      expect(snapshotHtml(find('[data-item="rare-candy"]'))).toMatchSnapshot();
    },
  );

  it('has a summary of everything on sale, in both languages', async () => {
    const { shown } = await setup();
    for (const id of shown().slice(1)) {
      expect(itemSummary(id!, 'es', true)).toBeTruthy();
      expect(itemSummary(id!, 'en', true)).toBeTruthy();
    }
    expect(itemSummary('charcoal', 'en')).toBe('Its Fire-type moves deal 20% more damage.');
    expect(itemSummary('charcoal', 'en', true)).toBe('+20% Fire damage');
    expect(itemSummary('leftovers', 'en')).toBeNull();
  });
});
