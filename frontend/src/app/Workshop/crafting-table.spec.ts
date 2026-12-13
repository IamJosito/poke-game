import { ITEM_MAX } from '../models/inventory.model';
import {
  clearSlot,
  craftsOf,
  EMPTY_TABLE,
  fillRecipe,
  fitTable,
  placedUnits,
  placeUnit,
  recipeFor,
  spendTable,
  Table,
} from './crafting-table';
import { RECIPES } from './workshop-items';

const pokeBall = (quantity: number): Table =>
  RECIPES.find(({ ball }) => ball === 'poke-ball')!.grid.map((itemId) =>
    itemId ? { itemId, quantity } : null,
  );

describe('crafting table', () => {
  it('lays a recipe one unit at a time, clearing what is not part of it', () => {
    const grid = pokeBall(1).map((slot) => slot?.itemId ?? null);
    const owned = new Map([
      ['red-apricorn', 6],
      ['copper', 5],
    ]);

    const once = fillRecipe(placeUnit(EMPTY_TABLE, 0, 'iron'), grid, owned)!;
    expect(once).toEqual(pokeBall(1));

    // Four more red apricorns are needed and only two are left
    const twice = fillRecipe(once, grid, owned)!;
    expect(twice.map((slot) => slot?.quantity ?? 0)).toEqual([0, 2, 0, 2, 2, 1, 0, 1, 0]);
  });

  it('lays nothing when not a single unit fits', () => {
    const grid = pokeBall(1).map((slot) => slot?.itemId ?? null);

    expect(fillRecipe(EMPTY_TABLE, grid, new Map())).toBeNull();
    expect(
      fillRecipe(
        pokeBall(ITEM_MAX),
        grid,
        new Map([
          ['red-apricorn', ITEM_MAX * 4],
          ['copper', ITEM_MAX],
        ]),
      ),
    ).toBeNull();
  });

  it('adds up the same material and replaces another one', () => {
    let table = placeUnit(EMPTY_TABLE, 4, 'copper');
    table = placeUnit(table, 4, 'copper');
    expect(table[4]).toEqual({ itemId: 'copper', quantity: 2 });
    expect(placedUnits(table, 'copper')).toBe(2);

    table = placeUnit(table, 4, 'iron');
    expect(table[4]).toEqual({ itemId: 'iron', quantity: 1 });
    expect(clearSlot(table, 4)).toEqual(EMPTY_TABLE);
  });

  it('keeps no more than the maximum in a slot', () => {
    const full: Table = EMPTY_TABLE.map(() => ({ itemId: 'copper', quantity: ITEM_MAX }));

    expect(placeUnit(full, 0, 'copper')[0]?.quantity).toBe(ITEM_MAX);
  });

  it('keeps no more of a material than there is', () => {
    const table = fitTable(
      pokeBall(2),
      new Map([
        ['red-apricorn', 3],
        ['copper', 5],
      ]),
    );

    expect(table[1]?.quantity).toBe(2);
    expect(table[3]?.quantity).toBe(1);
    expect(table[5]).toBeNull();
    expect(table[4]?.quantity).toBe(2);
    expect(fitTable(pokeBall(1), new Map())).toEqual(EMPTY_TABLE);
  });

  it('makes only the unlocked recipe of its exact shape', () => {
    const unlocked = new Set(['poke-ball']);

    expect(recipeFor(pokeBall(1), RECIPES, unlocked)?.ball).toBe('poke-ball');
    expect(recipeFor(pokeBall(1), RECIPES, new Set())).toBeNull();
    expect(recipeFor(placeUnit(pokeBall(1), 0, 'copper'), RECIPES, unlocked)).toBeNull();
    expect(recipeFor(EMPTY_TABLE, RECIPES, unlocked)).toBeNull();
  });

  it('crafts as many times as the slot with the fewest units, and keeps the rest', () => {
    const table = placeUnit(placeUnit(pokeBall(2), 4, 'copper'), 4, 'copper');

    expect(craftsOf(table)).toBe(2);
    expect(craftsOf(EMPTY_TABLE)).toBe(0);
    const left = spendTable(table, 2);
    expect(left[1]).toBeNull();
    expect(left[4]).toEqual({ itemId: 'copper', quantity: 2 });
  });
});
