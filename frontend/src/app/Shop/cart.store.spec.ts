import { TestBed } from '@angular/core/testing';
import { loadHeldItems } from '../catalog/held-items';
import { CartStore } from './cart.store';
import { BALLS_ON_SALE, giftsFor, isAccountOnly, priceOf } from './shop-catalog';

describe('CartStore', () => {
  const setup = () => TestBed.inject(CartStore);

  it('adds items, keeps one line each, and adds up the total', () => {
    const cart = setup();

    cart.add('ball', 'poke-ball');
    cart.add('ball', 'poke-ball', 24);
    cart.add('ball', 'luxury-ball');
    cart.add('card-style', 'league-pass');

    expect(cart.lines()).toMatchSnapshot();
    expect(cart.total()).toBe(25 * 200 + 3000 + 5000);
    expect(cart.count()).toBe(27);
  });

  it('gives a Premier Ball for every 10 balls, whatever their kind', () => {
    const cart = setup();

    cart.set('ball', 'poke-ball', 6);
    cart.set('ball', 'net-ball', 3);
    expect(cart.gifts()).toBe(0);
    cart.set('ball', 'dusk-ball', 11);
    cart.add('trainer-sprite', 'brock');

    expect(cart.gifts()).toBe(2);
    expect(giftsFor(9)).toBe(0);
    expect(giftsFor(10)).toBe(1);
  });

  it('keeps quantities between none and the most a purchase takes, a cosmetic only once', () => {
    const cart = setup();

    cart.set('ball', 'poke-ball', 5000);
    cart.add('card-style', 'league-pass', 3);
    cart.set('ball', 'great-ball', 2.7);
    cart.set('ball', 'ultra-ball', Number.NaN);

    expect(cart.quantity('ball', 'poke-ball')).toBe(999);
    expect(cart.quantity('card-style', 'league-pass')).toBe(1);
    expect(cart.quantity('ball', 'great-ball')).toBe(2);
    expect(cart.quantity('ball', 'ultra-ball')).toBe(0);

    cart.set('ball', 'poke-ball', -3);
    cart.remove('card-style', 'league-pass');
    expect(cart.lines()).toEqual([{ kind: 'ball', id: 'great-ball', quantity: 2 }]);
    cart.clear();
    expect(cart.lines()).toEqual([]);
  });

  it('sells the balls of the catalog at the prices of the server, and nothing else', () => {
    expect(BALLS_ON_SALE.map(({ ball, price }) => `${ball.name} ${price}`)).toMatchSnapshot();
    expect(priceOf('ball', 'master-ball')).toBeNull();
    expect(priceOf('ball', 'premier-ball')).toBeNull();
    expect(priceOf('card-style', 'classic')).toBeNull();
    expect(priceOf('trainer-sprite', 'brock')).toBe(500);
  });

  it('takes berries by the unit like balls, which do not count for the gift ball', () => {
    const cart = setup();

    cart.set('berry', 'chilan-berry', 12);
    cart.add('berry', 'rawst-berry');
    cart.set('berry', 'pecha-berry', 5000);

    expect(cart.quantity('berry', 'pecha-berry')).toBe(999);
    expect(cart.total()).toBe(12 * 600 + 2000 + 999 * 1000);
    expect(cart.gifts()).toBe(0);
    expect(priceOf('berry', 'unknown-berry')).toBeNull();
  });

  it('takes one of each item to hold, which does not count for the gift ball', async () => {
    await loadHeldItems();
    const cart = setup();

    cart.add('held-item', 'charcoal', 12);
    cart.set('berry', 'sitrus-berry', 3);

    expect(cart.quantity('held-item', 'charcoal')).toBe(1);
    expect(cart.total()).toBe(4000 + 3 * 1500);
    expect(cart.gifts()).toBe(0);
    // The rare ones are not sold, and the berries are not items
    expect(priceOf('held-item', 'leftovers')).toBeNull();
    expect(priceOf('held-item', 'sitrus-berry')).toBeNull();
    expect(priceOf('berry', 'charcoal')).toBeNull();
  });

  it('knows what only an account can have', () => {
    expect(isAccountOnly('held-item', 'charcoal')).toBe(true);
    expect(isAccountOnly('berry', 'sitrus-berry')).toBe(true);
    expect(isAccountOnly('berry', 'cheri-berry')).toBe(false);
    expect(isAccountOnly('ball', 'poke-ball')).toBe(false);
  });
});
