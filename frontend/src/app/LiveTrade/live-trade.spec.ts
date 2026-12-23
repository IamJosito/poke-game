import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { CAPTURES_URL, COPIES_URL } from '../services/capture.service';
import { LIVE_TRADES_URL } from '../services/friend.service';
import { FIRST_GENERATION_URL } from '../services/pokemon.service';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { PageClock } from '../shared/Standby/page-clock';
import { LiveTradeStore } from '../store/live-trade.store';
import { loadHeldItems } from '../catalog/held-items';
import { copyOf } from '../testing/captures';
import { BROCK, settleFriends } from '../testing/friends';
import { snapshotHtml } from '../testing/html';
import { fakeImages } from '../testing/image';
import {
  fakeLiveConnection,
  HAUNTER_OFFER,
  PIKACHU_OFFER,
  situationOf,
  tableOf,
} from '../testing/live-trade';
import { storeSession } from '../testing/session';
import { LiveTradeComponent } from './live-trade';

describe('LiveTradeComponent', () => {
  afterEach(() => {
    localStorage.clear();
    document.body.replaceChildren();
    vi.restoreAllMocks();
  });

  const NAMES: Record<number, string> = { 25: 'pikachu', 93: 'haunter', 94: 'gengar' };
  const COPIES = [
    copyOf({ id: 1, pokemonId: 25, level: 34, slot: 0, heldItem: 'electric-gem' }),
    copyOf({ id: 2, pokemonId: 94, level: 40, slot: 1, protected: true }),
    copyOf({ id: 3, pokemonId: 93, level: 12, slot: 2 }),
  ];

  async function setup({ phone = false, table = tableOf() } = {}) {
    storeSession();
    const live = fakeLiveConnection();
    TestBed.configureTestingModule({
      imports: [LiveTradeComponent],
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        fakeImages({ automatic: true }).provider,
        live.provider,
        { provide: PHONE_SCREEN, useValue: () => phone },
      ],
    });
    // The menu and the title bar are deferred blocks
    await TestBed.compileComponents();
    const back = vi.spyOn(history, 'back').mockImplementation(() => undefined);
    const push = vi.spyOn(history, 'pushState');
    const http = TestBed.inject(HttpTestingController);
    const store = TestBed.inject(LiveTradeStore);
    void store.load();
    http.expectOne(LIVE_TRADES_URL).flush(situationOf({ room: 'room' }));
    await settleFriends();
    live.tell({ type: 'trade', ...table });

    const fixture = TestBed.createComponent(LiveTradeComponent);
    document.body.appendChild(fixture.nativeElement);
    const element = fixture.nativeElement as HTMLElement;
    const settle = async () => {
      for (let turn = 0; turn < 3; turn++) {
        TestBed.tick();
        http.match(FIRST_GENERATION_URL).forEach((request) =>
          request.flush({
            count: 151,
            next: null,
            previous: null,
            results: Object.entries(NAMES).map(([id, name]) => ({
              name,
              url: `https://pokeapi.co/api/v2/pokemon/${id}/`,
            })),
          }),
        );
        http.match(CAPTURES_URL).forEach((request) => request.flush({ captures: [] }));
        http
          .match(COPIES_URL)
          .forEach((request) => request.flush({ copies: COPIES, boxSize: 30, boxes: 40 }));
        await settleFriends();
      }
      TestBed.tick();
    };
    await settle();
    // The names of the abilities are in a file of their own
    await vi.waitFor(() => {
      TestBed.tick();
      expect(element.querySelector('[data-side="mine"]')).not.toBeNull();
    });
    const find = <T extends HTMLElement = HTMLButtonElement>(selector: string) =>
      element.querySelector<T>(selector)!;
    const tell = async (next: ReturnType<typeof tableOf>) => {
      live.tell({ type: 'trade', ...next });
      await settle();
    };
    const side = (name: 'mine' | 'theirs') =>
      find(`[data-side="${name}"]`).textContent!.replace(/\s+/g, ' ').trim();
    return { fixture, element, live, store, find, tell, side, settle, back, push };
  }

  it('waits for each one to choose', async () => {
    const { find, side, live, settle } = await setup();
    expect(find('h1').textContent).toBe('Trade with Brock');
    expect(side('mine')).toBe('You offer Choose one from your Box Not confirmed');
    expect(side('theirs')).toBe('Brock offers They are choosing… Not confirmed');
    expect(find('[data-testid="confirm-trade"]').disabled).toBe(true);
    expect(find('[data-copy="2"]').disabled).toBe(true);

    find('[data-copy="1"]').click();
    await settle();
    expect(find('[data-copy="1"]').getAttribute('aria-pressed')).toBe('true');
    expect(live.said).toEqual([{ type: 'offer', copyId: 1 }]);

    // The server says no: nothing is chosen
    live.tell({ type: 'error', code: 'COPY_NOT_AVAILABLE' });
    live.tell({ type: 'trade', ...tableOf() });
    await settle();
    expect(find('[role="alert"]').textContent).toContain('can’t be sent any more');
    expect(find('[data-copy="1"]').getAttribute('aria-pressed')).toBe('false');
  });

  it('says which item stays, by name once both have chosen', async () => {
    await loadHeldItems();
    const note = (element: HTMLElement) =>
      element.querySelector('[data-items-note]')!.textContent!.trim();
    const { element, tell } = await setup();
    expect(note(element)).toBe(
      'Pokémon travel without their items: what they hold stays with its owner.',
    );

    await tell(tableOf({ pokemon: PIKACHU_OFFER }));
    expect(note(element)).toBe(
      'They travel without items. Your Electric Gem goes back to the Bag.',
    );
    await tell(tableOf({ pokemon: PIKACHU_OFFER }, { pokemon: HAUNTER_OFFER }));
    expect(note(element)).toBe(
      'Pokémon travel without their items. Your Electric Gem goes back to your Bag and what Haunter holds stays with Brock.',
    );
  });

  it('shows both offers, and waits for the friend after confirming', async () => {
    const offers = [{ pokemon: PIKACHU_OFFER }, { pokemon: HAUNTER_OFFER }] as const;
    const { element, find, tell, side, live } = await setup({ table: tableOf(...offers) });
    await vi.waitFor(() => {
      TestBed.tick();
      expect(side('mine')).toContain('Static');
    });
    expect(snapshotHtml(find('.room'))).toMatchSnapshot();
    expect(element.querySelector('[data-testid="reconnecting"]')).toBeNull();

    await tell(tableOf(offers[0], { ...offers[1], confirmed: true }));
    expect(side('theirs')).toContain('Evolves when traded');
    expect(side('theirs')).toContain('Brock has confirmed');
    find('[data-testid="confirm-trade"]').click();
    expect(live.said).toEqual([{ type: 'confirm', revision: 2 }]);

    await tell(tableOf({ ...offers[0], confirmed: true }, offers[1]));
    expect(side('mine')).toContain('You have confirmed');
    const confirm = find('[data-testid="confirm-trade"]');
    expect(confirm.disabled).toBe(true);
    expect(confirm.textContent!.trim()).toBe('Waiting for Brock…');
    expect(find('[data-testid="copy-grid"]').hasAttribute('inert')).toBe(true);
  });

  it('says less on phones', async () => {
    const { find, side } = await setup({
      phone: true,
      table: tableOf(
        { pokemon: PIKACHU_OFFER },
        { pokemon: HAUNTER_OFFER, confirmed: true, connected: false },
      ),
    });
    expect(find('h1').textContent).toBe('Trade');
    expect(side('theirs')).toContain('Has confirmed');
    expect(find('[data-testid="reconnecting"]').textContent).toBe('Reconnecting…');
  });

  it('leaves the page waiting, and gives it back', async () => {
    const { fixture, back, push } = await setup();
    const clock = TestBed.inject(PageClock);
    expect(clock.paused()).toBe(true);
    // Its own goes on
    expect(fixture.debugElement.injector.get(PageClock).paused()).toBe(false);
    expect(push).toHaveBeenCalledTimes(1);
    fixture.destroy();
    expect(clock.paused()).toBe(false);
    expect(back).toHaveBeenCalledTimes(1);
  });

  it.each([
    [
      'the button',
      (find: (s: string) => HTMLElement) => find('[data-testid="cancel-trade"]').click(),
    ],
    ['the arrow', (find: (s: string) => HTMLElement) => find('[data-testid="back"]').click()],
    [
      'Escape',
      (find: (s: string) => HTMLElement) =>
        find('dialog').dispatchEvent(new Event('cancel', { cancelable: true })),
    ],
  ])('calls the trade off with %s', async (_, leave) => {
    const { find, live, store } = await setup();
    leave(find);
    expect(live.said).toEqual([{ type: 'cancel' }]);
    expect(store.inside()).toBe(false);
  });

  it('calls it off with the back of the browser, without going back twice', async () => {
    const { fixture, live, back } = await setup();
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(live.said).toEqual([{ type: 'cancel' }]);
    fixture.destroy();
    expect(back).not.toHaveBeenCalled();
  });

  it('calls it off to go to another page', async () => {
    const { fixture, live, back } = await setup();
    await TestBed.inject(Router).navigateByUrl('/shop');
    expect(live.said).toEqual([{ type: 'cancel' }]);
    fixture.destroy();
    expect(back).not.toHaveBeenCalled();
  });

  it('ends with the animation of what each one got', async () => {
    const { find, live, store, settle } = await setup({
      table: tableOf({ pokemon: PIKACHU_OFFER }, { pokemon: HAUNTER_OFFER }),
    });
    live.tell({
      type: 'traded',
      friend: BROCK,
      sent: { pokemonId: 25, shiny: false, level: 34 },
      received: { copy: copyOf({ id: 9, pokemonId: 94, shiny: true }), evolvedFrom: 93 },
    });
    await settle();
    await vi.waitFor(() => {
      TestBed.tick();
      expect(find('[data-testid="trade-message"]').textContent).toContain('Pikachu');
    });
    // The arrow of the animation; there is nothing left to call off
    find('[data-testid="trade-animation"] button').click();
    expect(live.said).toEqual([]);
    expect(store.inside()).toBe(false);
  });
});
