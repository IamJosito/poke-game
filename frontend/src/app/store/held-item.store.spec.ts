import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PokemonCopy } from '../models/capture.model';
import { COPIES_URL } from '../services/capture.service';
import { HELD_ITEMS_URL } from '../services/held-item.service';
import { INVENTORY_URL } from '../services/inventory.service';
import { SoundService } from '../sound/sound.service';
import { copyOf } from '../testing/captures';
import { flushHeldItems, heldItemsOf, TRIO } from '../testing/held-items';
import { flushInventory, settle } from '../testing/inventory';
import { storeSession } from '../testing/session';
import { CaptureStore } from './capture.store';
import { HeldItemStore, planHold } from './held-item.store';
import { InventoryStore } from './inventory.store';

const [BULBASAUR, IVYSAUR, VENUSAUR] = TRIO;
const holding = (copy: PokemonCopy, heldItem: string | null, more: Partial<PokemonCopy> = {}) => ({
  ...copy,
  heldItem,
  ...more,
});

describe('planHold', () => {
  it('takes the item from the bag, or else from who holds it', () => {
    const holder = holding(IVYSAUR, 'leftovers');

    expect(planHold(BULBASAUR, 'leftovers', [BULBASAUR], 1)).toEqual({ from: null, problem: null });
    expect(planHold(BULBASAUR, 'leftovers', [BULBASAUR, holder], 0)).toEqual({
      from: holder,
      problem: null,
    });
    // The one of the team gives it up before the ones of the Boxes
    const boxed = holding(VENUSAUR, 'oran-berry');
    const member = holding(IVYSAUR, 'oran-berry');
    expect(planHold(BULBASAUR, 'oran-berry', [boxed, BULBASAUR, member], 0).from).toBe(member);
  });

  it('never repeats an item in the team, but does in the Boxes', () => {
    const copies = [BULBASAUR, holding(IVYSAUR, 'oran-berry'), VENUSAUR];

    expect(planHold(BULBASAUR, 'oran-berry', copies, 2).problem).toBe('repeated');
    expect(planHold(VENUSAUR, 'oran-berry', copies, 2).problem).toBeNull();
  });

  it('leaves alone the ones a friend decides about', () => {
    const reserved = holding(VENUSAUR, 'leftovers', { reserved: true });

    expect(planHold(reserved, 'magnet', [reserved], 1).problem).toBe('reserved');
    expect(planHold(BULBASAUR, 'leftovers', [BULBASAUR, reserved], 0).problem).toBe('reserved');
  });

  it('says when it holds it already or there is none', () => {
    const holder = holding(IVYSAUR, 'leftovers');

    expect(planHold(holder, 'leftovers', [holder], 0).problem).toBe('held');
    expect(planHold(BULBASAUR, 'magnet', [BULBASAUR], 0).problem).toBe('notOwned');
  });
});

describe('HeldItemStore', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  async function setup(copies: PokemonCopy[] = TRIO, bag: Record<string, number> = {}) {
    storeSession();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const play = vi.spyOn(TestBed.inject(SoundService), 'play').mockImplementation(() => undefined);
    const http = TestBed.inject(HttpTestingController);
    const store = TestBed.inject(HeldItemStore);
    const captures = TestBed.inject(CaptureStore);
    store.show();
    const turn = async () => {
      TestBed.tick();
      await settle();
      TestBed.tick();
    };
    await turn();
    flushHeldItems(http, copies, bag);
    await turn();
    const held = () => captures.copies().map(({ heldItem }) => heldItem ?? null);
    return { store, captures, http, play, turn, held };
  }

  it('gives an item, and shows who lost it without asking for the copies again', async () => {
    const copies = [holding(BULBASAUR, 'leftovers'), IVYSAUR, VENUSAUR];
    const { store, http, play, turn, held } = await setup(copies);
    expect(store.holders().get('leftovers')).toEqual([copies[0]]);

    const done = store.hold(IVYSAUR, 'leftovers');
    expect(store.saving()).toBe(true);
    // One at a time
    expect(await store.hold(VENUSAUR, 'leftovers')).toBe('heldItems.failed');
    const request = http.expectOne(`${COPIES_URL}/2/held-item`);
    expect([request.request.method, request.request.body]).toEqual([
      'PUT',
      { itemId: 'leftovers' },
    ]);
    request.flush(holding(IVYSAUR, 'leftovers'));
    await turn();
    const after = [BULBASAUR, holding(IVYSAUR, 'leftovers'), VENUSAUR];
    http.expectOne(HELD_ITEMS_URL).flush(heldItemsOf(after));
    expect(await done).toBeNull();
    await turn();

    expect(held()).toEqual([null, 'leftovers', null]);
    expect(store.saving()).toBe(false);
    expect(play.mock.calls).toEqual([['equip']]);
    http.expectNone(COPIES_URL);
    http.expectNone(HELD_ITEMS_URL);
  });

  it('takes an item off with its own sound, and counts the berries of the bag again', async () => {
    const copies = [holding(BULBASAUR, 'cheri-berry'), IVYSAUR, VENUSAUR];
    const { store, http, play, turn, held } = await setup(copies);
    const inventory = TestBed.inject(InventoryStore);
    inventory.show();
    TestBed.tick();
    await flushInventory(http, { berries: [] });

    const done = store.hold(copies[0], null);
    http.expectOne(`${COPIES_URL}/1/held-item`).flush(BULBASAUR);
    await turn();
    http.expectOne(HELD_ITEMS_URL).flush(heldItemsOf(TRIO, { 'cheri-berry': 1 }));
    await flushInventory(http, { berries: [{ id: 'cheri-berry', quantity: 1 }] });
    expect(await done).toBeNull();

    expect(play.mock.calls).toEqual([['unequip']]);
    expect(held()).toEqual([null, null, null]);
    expect(inventory.berries().get('cheri-berry')).toBe(1);
    expect(store.owned().get('cheri-berry')?.quantity).toBe(1);
  });

  it.each([
    ['ITEM_REPEATED', 'heldItems.repeated'],
    ['ITEM_NOT_OWNED', 'heldItems.notOwned'],
    ['COPY_RESERVED', 'errors.reserved'],
    ['OTHER', 'heldItems.failed'],
  ])('says why it could not be (%s), quietly, and asks what there is', async (code, key) => {
    const { store, http, play, turn } = await setup(TRIO, { magnet: 1 });

    const done = store.hold(BULBASAUR, 'magnet');
    http
      .expectOne(`${COPIES_URL}/1/held-item`)
      .flush({ error: '', code }, { status: 409, statusText: 'Conflict' });

    expect(await done).toBe(key);
    await turn();
    http.expectOne(HELD_ITEMS_URL);
    expect(play).not.toHaveBeenCalled();
  });

  it('asks again when a Pokémon left with its item, and not when one only moved', async () => {
    const copies = [holding(BULBASAUR, 'leftovers'), IVYSAUR, VENUSAUR];
    const { store, captures, http, turn } = await setup(copies);

    void captures.moveCopy(VENUSAUR, 1, 5);
    await turn();
    http
      .expectOne(`${COPIES_URL}/3/position`)
      .flush({ copies: [copies[0], IVYSAUR, { ...VENUSAUR, slot: 5 }], boxSize: 30, boxes: 40 });
    await turn();
    http.expectNone(HELD_ITEMS_URL);

    void captures.releaseCopies([copies[0]]);
    http
      .expectOne(`${COPIES_URL}/release`)
      .flush({ copies: [IVYSAUR, VENUSAUR], boxSize: 30, boxes: 40 });
    await turn();
    http.expectOne(HELD_ITEMS_URL).flush(heldItemsOf([IVYSAUR, VENUSAUR], { leftovers: 1 }));
    await turn();

    expect(store.owned().get('leftovers')).toEqual({ id: 'leftovers', quantity: 1, copyIds: [] });
    http.expectNone(HELD_ITEMS_URL);
  });

  it('says that the items could not be loaded, and tries again', async () => {
    storeSession();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);
    const store = TestBed.inject(HeldItemStore);
    store.show();
    TestBed.tick();
    http.expectOne(HELD_ITEMS_URL).flush(null, { status: 500, statusText: 'Error' });
    await settle();
    expect([store.failed(), store.loaded()]).toEqual([true, false]);

    // The next screen that needs them
    store.show();
    http.expectOne(HELD_ITEMS_URL).flush({ items: [] });
    await settle();
    expect([store.failed(), store.loaded()]).toEqual([false, true]);
  });

  it('asks for nothing without a session', async () => {
    storeSession(null);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const store = TestBed.inject(HeldItemStore);
    store.show();
    TestBed.tick();

    TestBed.inject(HttpTestingController).expectNone(HELD_ITEMS_URL);
    expect(store.plan(copyOf({ teamSlot: 0 }), 'magnet').problem).toBe('notOwned');
  });
});
