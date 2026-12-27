import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PokemonCopy } from '../../../models/capture.model';
import { FriendInbox } from '../../../models/friend.model';
import { CAPTURES_URL, COPIES_URL } from '../../../services/capture.service';
import { FRIENDS_URL } from '../../../services/friend.service';
import { POKEMON_LIST_URL } from '../../../services/pokemon.service';
import { loadHeldItems } from '../../../catalog/held-items';
import { copyOf } from '../../../testing/captures';
import {
  BROCK,
  BROCK_TRADE,
  DAWN,
  DAWN_GIFT,
  flushFriends,
  SENT_GIFT,
  SENT_TRADE,
  settleFriends,
} from '../../../testing/friends';
import { snapshotHtml } from '../../../testing/html';
import { fakeImages } from '../../../testing/image';
import { storeSession } from '../../../testing/session';
import { FriendsPanelComponent } from '../friends-panel';

/** The trades and gifts of the friends panel, with its dialogs */
describe('Trades with friends', () => {
  afterEach(() => {
    localStorage.clear();
    document.body.replaceChildren();
  });

  const NAMES: Record<number, string> = {
    25: 'pikachu',
    67: 'machoke',
    93: 'haunter',
    94: 'gengar',
    131: 'lapras',
    133: 'eevee',
  };
  const COPIES = [
    copyOf({ id: 1, pokemonId: 25, level: 34, slot: 0, heldItem: 'electric-gem' }),
    copyOf({ id: 2, pokemonId: 25, level: 21, slot: 1, working: true }),
    copyOf({ id: 3, pokemonId: 25, level: 40, slot: 2, protected: true }),
    copyOf({ id: 4, pokemonId: 133, level: 22, slot: 3, shiny: true }),
    copyOf({ id: 5, pokemonId: 67, level: 31, slot: 4, reserved: true }),
    copyOf({ id: 6, pokemonId: 131, level: 50, box: null, slot: null, teamSlot: 0 }),
  ];

  async function setup({ offers = {} as Partial<FriendInbox>, copies = COPIES, boxes = 40 } = {}) {
    storeSession();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        fakeImages({ automatic: true }).provider,
      ],
    });
    const fixture = TestBed.createComponent(FriendsPanelComponent);
    document.body.appendChild(fixture.nativeElement);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    const element = fixture.nativeElement as HTMLElement;
    // Not until it is stable: a screen that has just opened waits for the Pokémon
    const settle = async () => {
      await settleFriends();
      TestBed.tick();
      await settleFriends();
      TestBed.tick();
    };
    const friends = (inbox: Partial<FriendInbox> = {}) =>
      flushFriends(http, [BROCK, DAWN], [], inbox);
    /** Answers what asks for the Pokémon, which only some screens do */
    const load = async (owned: PokemonCopy[] = copies) => {
      TestBed.tick();
      for (const request of http.match(POKEMON_LIST_URL)) {
        request.flush({
          count: 151,
          next: null,
          previous: null,
          results: Object.entries(NAMES).map(([id, name]) => ({
            name,
            url: `https://pokeapi.co/api/v2/pokemon/${id}/`,
          })),
        });
      }
      http.match(CAPTURES_URL).forEach((request) => request.flush({ captures: [] }));
      http
        .match(COPIES_URL)
        .forEach((request) => request.flush({ copies: owned, boxSize: 30, boxes }));
      await settle();
    };
    const find = <T extends HTMLElement = HTMLButtonElement>(selector: string) =>
      element.querySelector<T>(selector)!;
    const press = async (selector: string) => {
      find(selector).click();
      await settle();
    };
    await friends(offers);
    await settle();
    return { element, http, settle, friends, load, find, press };
  }

  type Context = Awaited<ReturnType<typeof setup>>;

  /** The dialog of an option in the menu of Brock */
  async function openFromMenu(context: Context, option: string) {
    await context.press('[data-friend="2"]');
    await context.press(`[data-testid="${option}"]`);
    await context.load();
  }

  it('asks a friend for a species in exchange for a copy', async () => {
    const context = await setup();
    const { element, http, find, press, friends, settle } = context;
    await openFromMenu(context, 'ask-trade');

    // The team is not there, and what cannot be sent says why
    const slots = [...element.querySelectorAll<HTMLButtonElement>('[data-copy]')];
    expect(slots.map(({ disabled }) => disabled)).toEqual([false, true, true, false, true]);
    expect(slots.map((slot) => slot.querySelector('small')!.textContent)).toEqual([
      'Lv. 34',
      'Working',
      'Locked',
      'Lv. 22',
      'Locked',
    ]);
    expect(find('[data-testid="send-trade"]').disabled).toBe(true);
    expect(snapshotHtml(find('app-trade-dialog'))).toMatchSnapshot();

    expect(find('[data-leaving-items]')).toBeNull();
    await press('[data-copy="1"]');
    await loadHeldItems();
    await settle();
    expect(find('app-leaving-items').textContent!.trim()).toBe(
      'It travels without its item. Your Electric Gem goes back to your Bag.',
    );
    await press('[data-species="131"]');
    expect(find('[data-testid="trade-summary"]').textContent).toContain('Pikachu');
    expect(find('[data-testid="trade-summary"]').textContent).toContain('Lapras');
    await press('[data-testid="send-trade"]');
    const request = http.expectOne(`${FRIENDS_URL}/2/trades`);
    expect(request.request.body).toEqual({ copyId: 1, pokemonId: 131 });
    request.flush(SENT_TRADE);
    await settle();
    await friends({ sent: [SENT_TRADE] });
    await settle();

    expect(find('app-trade-dialog')).toBeNull();
    expect(find('[data-friend-menu]')).toBeNull();
  });

  it('finds a species by its name or its number', async () => {
    const context = await setup();
    await openFromMenu(context, 'ask-trade');
    const field = context.find<HTMLInputElement>('[data-testid="species-search"]');
    const found = async (text: string) => {
      field.value = text;
      field.dispatchEvent(new Event('input'));
      await context.settle();
      return [...context.element.querySelectorAll<HTMLElement>('[data-species]')].map(
        ({ dataset }) => Number(dataset['species']),
      );
    };

    expect(await found('GENG')).toEqual([94]);
    expect(await found('#025')).toEqual([25]);
    expect(await found('13')).toEqual([131, 133]);
    expect(await found('missingno')).toEqual([]);
    expect(context.find('app-trade-dialog').textContent).toContain('No Pokémon matches.');
  });

  it('gives a copy, and says when it cannot be sent any more', async () => {
    const context = await setup();
    const { http, find, press, settle, friends, load } = context;
    await openFromMenu(context, 'give-gift');
    expect(find('[data-testid="send-gift"]').disabled).toBe(true);

    await press('[data-copy="4"]');
    expect(find('[data-testid="gift-preview"]').textContent).toContain('Lv. 22 · For Brock');
    expect(snapshotHtml(find('app-gift-dialog'))).toMatchSnapshot();
    await press('[data-testid="send-gift"]');
    http
      .expectOne(`${FRIENDS_URL}/2/gifts`)
      .flush({ code: 'COPY_NOT_AVAILABLE' }, { status: 409, statusText: 'Conflict' });
    await settle();
    await load();
    expect(find('app-gift-dialog [role="alert"]').textContent!.trim()).toBe(
      'That Pokémon can’t be sent any more.',
    );

    await press('[data-copy="1"]');
    expect(find('app-gift-dialog [role="alert"]')).toBeNull();
    await press('[data-testid="send-gift"]');
    http.expectOne(`${FRIENDS_URL}/2/gifts`).flush(SENT_GIFT);
    await settle();
    await friends({ sent: [SENT_GIFT] });
    await settle();
    expect(find('app-gift-dialog')).toBeNull();
  });

  it('does not give the last Pokémon of an account', async () => {
    const context = await setup({ copies: [COPIES[3]] });
    const { http, find, press } = context;
    await openFromMenu(context, 'give-gift');
    await press('[data-copy="4"]');

    expect(find('app-gift-dialog [role="alert"]').textContent!.trim()).toBe(
      'The last Pokémon of an account cannot be given away.',
    );
    expect(find('[data-testid="send-gift"]').disabled).toBe(true);
    http.expectNone(`${FRIENDS_URL}/2/gifts`);
  });

  it('goes back to the menu when nothing is sent', async () => {
    const context = await setup();
    await openFromMenu(context, 'give-gift');
    await context.press('[data-cancel]');
    expect(context.find('app-gift-dialog')).toBeNull();
    expect(document.activeElement).toBe(context.find('[data-testid="give-gift"]'));
  });

  it('lists what was received and what was sent, with what can be done', async () => {
    const wantsLapras = { ...BROCK_TRADE, id: 30, wantedPokemonId: 131 };
    const { find, press, load, element } = await setup({
      offers: {
        trades: [BROCK_TRADE, wantsLapras],
        gifts: [DAWN_GIFT],
        sent: [SENT_TRADE, SENT_GIFT],
      },
    });
    expect(find('[data-testid="requests-tab"]').textContent).toContain('3');
    await press('[data-testid="requests-tab"]');
    await load();

    expect(find('[data-trade="21"] [data-accept]').disabled).toBe(false);
    // The only Lapras is in the team
    expect(find('[data-trade="30"] [data-accept]').disabled).toBe(true);
    expect(find('[data-trade="30"] [data-offer-error]').textContent!.trim()).toBe(
      'You don’t have any Lapras for this trade.',
    );
    expect(find('[data-gift="22"] [data-accept]').disabled).toBe(false);
    expect(element.querySelectorAll('[data-sent] [data-accept]')).toHaveLength(0);
    expect(snapshotHtml(find('.list'))).toMatchSnapshot();
  });

  it('keeps a gift waiting while the Boxes are full', async () => {
    const full = Array.from({ length: 30 }, (_, slot) => copyOf({ id: slot + 1, slot }));
    const { find, press, load } = await setup({
      offers: { gifts: [DAWN_GIFT] },
      copies: full,
      boxes: 1,
    });
    await press('[data-testid="requests-tab"]');
    await load();

    expect(find('[data-gift] [data-accept]').disabled).toBe(true);
    expect(find('[data-gift] [data-decline]').disabled).toBe(false);
    expect(find('[data-gift] [data-offer-error]').textContent!.trim()).toBe(
      'Your boxes are full. Free up some space to keep it.',
    );
  });

  it('keeps a gift, rejects a trade and cancels what was sent', async () => {
    const offers = { trades: [BROCK_TRADE], gifts: [DAWN_GIFT], sent: [SENT_GIFT] };
    const { find, press, load, http, settle, friends } = await setup({ offers });
    await press('[data-testid="requests-tab"]');
    await load();

    await press('[data-gift] [data-accept]');
    http.expectOne(`${FRIENDS_URL}/gifts/22/accept`).flush({ copy: COPIES[0], evolvedFrom: null });
    await settle();
    await friends({ trades: [BROCK_TRADE], sent: [SENT_GIFT] });
    await load();
    expect(find('[data-gift]')).toBeNull();

    await press('[data-trade] [data-decline]');
    http.expectOne(`${FRIENDS_URL}/trades/21/reject`).flush(null);
    await settle();
    await friends({ sent: [SENT_GIFT] });
    await load();

    await press('[data-sent] [data-decline]');
    http.expectOne(`${FRIENDS_URL}/gifts/24`).flush(null);
    await settle();
    await friends();
    await load();
    expect(find('[data-testid="no-requests"]')).not.toBeNull();
  });

  it('chooses which copy goes to accept a trade, and then tells it', async () => {
    const context = await setup({ offers: { trades: [BROCK_TRADE] } });
    const { find, press, load, http, settle, friends, element } = context;
    await press('[data-testid="requests-tab"]');
    await load();
    await press('[data-trade] [data-accept]');
    // The name of the ability comes from the catalogue
    await vi.waitFor(() => {
      TestBed.tick();
      expect(find('[data-copy="1"]').textContent).toContain('Static');
    });

    const copies = [...element.querySelectorAll<HTMLButtonElement>('[data-copy]')];
    expect(copies.map(({ dataset, disabled }) => [dataset['copy'], disabled])).toEqual([
      ['1', false],
      ['2', true],
      ['3', true],
    ]);
    expect(copies[0].getAttribute('aria-pressed')).toBe('true');
    expect(snapshotHtml(find('app-accept-dialog'))).toMatchSnapshot();

    await press('[data-testid="confirm-trade"]');
    const request = http.expectOne(`${FRIENDS_URL}/trades/21/accept`);
    expect(request.request.body).toEqual({ copyId: 1 });
    request.flush({ copy: copyOf({ id: 40, pokemonId: 94 }), evolvedFrom: 93 });
    await settle();
    await friends();
    await load();

    expect(find('app-accept-dialog')).toBeNull();
    expect(find('[data-testid="trade-animation"]').textContent).toContain('YOU');
    await press('[data-testid="back"]');
    expect(find('[data-testid="trade-animation"]')).toBeNull();
  });

  it('says why the copy chosen could not go, and offers another one', async () => {
    const { find, press, load, http, settle, friends } = await setup({
      offers: { trades: [BROCK_TRADE] },
    });
    await press('[data-testid="requests-tab"]');
    await load();
    await press('[data-trade] [data-accept]');
    await press('[data-testid="confirm-trade"]');
    http
      .expectOne(`${FRIENDS_URL}/trades/21/accept`)
      .flush({ code: 'COPY_NOT_AVAILABLE' }, { status: 409, statusText: 'Conflict' });
    await settle();
    await friends({ trades: [BROCK_TRADE] });
    await settle();
    expect(find('app-accept-dialog [role="alert"]').textContent!.trim()).toBe(
      'That Pokémon can’t be sent any more.',
    );
    await press('[data-close-x]');
    expect(find('app-accept-dialog')).toBeNull();
  });
});
