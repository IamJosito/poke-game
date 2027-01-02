import {
  filterOf,
  HELD_ITEM_FILTERS,
  heldItem,
  heldItemIconUrl,
  isGlobalItem,
  loadHeldItems,
  raresFirst,
} from './held-items';

describe('held items', () => {
  it('has every item with its texts, family, rarity, price and icon', async () => {
    const items = await loadHeldItems();

    expect(items).toHaveLength(232);
    expect(items.filter(({ rarity }) => rarity === 'rare')).toHaveLength(13);
    expect(
      items.filter(({ id }) => ['leftovers', 'fire-gem', 'oran-berry'].includes(id)),
    ).toMatchSnapshot();
    expect(await loadHeldItems()).toBe(items);
  });

  it('tells apart the global ones, which nobody holds', async () => {
    const items = await loadHeldItems();

    expect(items.filter(({ id }) => isGlobalItem(id)).map(({ id }) => id)).toEqual([
      'lucky-egg',
      'amulet-coin',
    ]);
  });

  it('takes the icons from PokeAPI', async () => {
    const [item] = await loadHeldItems();

    expect(heldItemIconUrl(item)).toBe(
      'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/silk-scarf.png',
    );
    expect(heldItemIconUrl({ ...item, icon: null })).toBeNull();
  });

  it('puts each item under one filter, the rare ones apart', async () => {
    const items = await loadHeldItems();
    const count = (filter: string) => items.filter((item) => filterOf(item) === filter).length;

    expect(Object.fromEntries(HELD_ITEM_FILTERS.map((filter) => [filter, count(filter)]))).toEqual({
      all: 0,
      berries: 47,
      boosters: 18,
      plates: 17,
      incenses: 7,
      gems: 18,
      support: 67,
      species: 42,
      rewards: 3,
      rare: 13,
    });
    expect(
      raresFirst(items)
        .slice(0, 13)
        .every(({ rarity }) => rarity === 'rare'),
    ).toBe(true);
    expect(heldItem('leftovers')?.name.en).toBe('Leftovers');
    expect(heldItem('potion')).toBeNull();
  });
});
