import { ITEM_MAX } from '../models/inventory.model';
import type { GridSlot } from '../models/workshop.model';
import type { Recipe } from './workshop-items';

/** The nine slots of the crafting table, by rows */
export type Table = readonly (GridSlot | null)[];

export const EMPTY_TABLE: Table = Array<null>(9).fill(null);

/** Units of a material on the table */
export function placedUnits(table: Table, itemId: string): number {
  return table.reduce((total, slot) => total + (slot?.itemId === itemId ? slot.quantity : 0), 0);
}

/** One more unit: the same material adds up and another one takes the place of what was there */
export function placeUnit(table: Table, index: number, itemId: string): Table {
  const slot = table[index];
  const quantity = slot?.itemId === itemId ? Math.min(ITEM_MAX, slot.quantity + 1) : 1;
  return table.map((old, position) => (position === index ? { itemId, quantity } : old));
}

export function clearSlot(table: Table, index: number): Table {
  return table.map((old, position) => (position === index ? null : old));
}

/**
 * The table of a recipe with one more unit on each of its slots, as far as there is of each
 * material. What already matched stays and the rest goes; `null` when not a single unit fits
 */
export function fillRecipe(
  table: Table,
  grid: readonly (string | null)[],
  owned: ReadonlyMap<string, number>,
): Table | null {
  let filled: Table = grid.map((itemId, index) => {
    const slot = table[index];
    return itemId && slot?.itemId === itemId ? slot : null;
  });
  let added = false;
  grid.forEach((itemId, index) => {
    const full = (filled[index]?.quantity ?? 0) >= ITEM_MAX;
    if (itemId && !full && placedUnits(filled, itemId) < (owned.get(itemId) ?? 0)) {
      filled = placeUnit(filled, index, itemId);
      added = true;
    }
  });
  return added ? filled : null;
}

/** The table with no more of each material than there is, emptying the slots left without any */
export function fitTable(table: Table, owned: ReadonlyMap<string, number>): Table {
  const left = new Map(owned);
  return table.map((slot) => {
    if (!slot) {
      return null;
    }
    const available = left.get(slot.itemId) ?? 0;
    const quantity = Math.min(slot.quantity, available);
    left.set(slot.itemId, available - quantity);
    return quantity > 0 ? { itemId: slot.itemId, quantity } : null;
  });
}

/** Whether the table has the shape of a recipe, which is not mirrored */
export function matches(table: Table, grid: readonly (string | null)[]): boolean {
  return grid.every((id, index) => (table[index]?.itemId ?? null) === id);
}

/** The unlocked recipe with the shape of the table, which is not mirrored */
export function recipeFor(
  table: Table,
  recipes: readonly Recipe[],
  unlocked: ReadonlySet<string>,
): Recipe | null {
  return recipes.find(({ ball, grid }) => unlocked.has(ball) && matches(table, grid)) ?? null;
}

/** Times the table can be crafted: as many units as its slot with the fewest */
export function craftsOf(table: Table): number {
  const quantities = table.flatMap((slot) => (slot ? [slot.quantity] : []));
  return quantities.length ? Math.min(...quantities) : 0;
}

/** What is left on the table after crafting [crafts] times */
export function spendTable(table: Table, crafts: number): Table {
  return table.map((slot) =>
    slot && slot.quantity > crafts
      ? { itemId: slot.itemId, quantity: slot.quantity - crafts }
      : null,
  );
}
