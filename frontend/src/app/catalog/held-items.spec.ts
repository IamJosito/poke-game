import { heldItemIconUrl, loadHeldItems } from './held-items';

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

  it('takes the icons from PokeAPI', async () => {
    const [item] = await loadHeldItems();

    expect(heldItemIconUrl(item)).toBe(
      'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/silk-scarf.png',
    );
    expect(heldItemIconUrl({ ...item, icon: null })).toBeNull();
  });
});
