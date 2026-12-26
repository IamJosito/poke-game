import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { InventoryStore } from '../../store/inventory.store';
import { flushInventory } from '../../testing/inventory';
import { storeSession } from '../../testing/session';
import { ballCount, BallInventoryService, LAST_BALL_KEY } from './ball-inventory.service';
import { BALLS } from './balls/ball-catalog';

describe('BallInventoryService', () => {
  afterEach(() => localStorage.clear());

  function setup(platform = 'browser', loggedIn = true) {
    storeSession(loggedIn ? undefined : null);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PLATFORM_ID, useValue: platform },
      ],
    });
    return TestBed.inject(BallInventoryService);
  }

  async function load(pokeballs: { id: string; quantity: number }[]) {
    TestBed.inject(InventoryStore).show();
    TestBed.tick();
    await flushInventory(TestBed.inject(HttpTestingController), { pokeballs });
  }

  it('offers only the balls the trainer has, in the order of the catalog', async () => {
    const inventory = setup();
    expect(inventory.owned()).toEqual([]);

    await load([
      { id: 'dusk-ball', quantity: 2 },
      { id: 'poke-ball', quantity: 3 },
    ]);

    expect(inventory.owned().map(({ name }) => name)).toEqual(['poke-ball', 'dusk-ball']);
    expect(inventory.counts().get('dusk-ball')).toBe(2);
    expect(inventory.lastThrown().name).toBe('poke-ball');
  });

  it('offers the basic ball for free in the arcade, with the ones the trainer has', async () => {
    const inventory = setup();
    expect(inventory.free().map(({ name }) => name)).toEqual(['poke-ball']);

    await load([{ id: 'luxury-ball', quantity: 1 }]);

    expect(inventory.free().map(({ name }) => name)).toEqual(['poke-ball', 'luxury-ball']);
  });

  it('leaves the Master Ball out of the arcade, where it would never run out', async () => {
    const inventory = setup();

    await load([{ id: 'master-ball', quantity: 1 }]);

    expect(inventory.owned().map(({ name }) => name)).toEqual(['master-ball']);
    expect(inventory.free().map(({ name }) => name)).toEqual(['poke-ball']);
  });

  it('remembers the last ball thrown', () => {
    const inventory = setup();

    inventory.remember(BALLS[3]);

    expect(inventory.lastThrown()).toBe(BALLS[3]);
    expect(localStorage.getItem(LAST_BALL_KEY)).toBe('master-ball');
  });

  it('starts with the one of the previous visit', () => {
    localStorage.setItem(LAST_BALL_KEY, 'dusk-ball');

    expect(setup().lastThrown().name).toBe('dusk-ball');
  });

  it('ignores balls it does not know', () => {
    localStorage.setItem(LAST_BALL_KEY, 'rotten-ball');

    expect(setup().lastThrown().name).toBe('poke-ball');
  });

  it('keeps nothing on the server', () => {
    localStorage.setItem(LAST_BALL_KEY, 'dusk-ball');
    const inventory = setup('server');

    expect(inventory.lastThrown().name).toBe('poke-ball');
    inventory.remember(BALLS[1]);
    expect(localStorage.getItem(LAST_BALL_KEY)).toBe('dusk-ball');
  });

  it('gives a visitor the basic ball only, without end', () => {
    const inventory = setup('browser', false);

    expect(inventory.unlimited()).toBe(true);
    expect(inventory.owned().map(({ name }) => name)).toEqual(['poke-ball']);
    expect(inventory.free().map(({ name }) => name)).toEqual(['poke-ball']);
    expect(ballCount(inventory.counts().get('poke-ball')!)).toBe('∞');
    expect(ballCount(3)).toBe('3');
  });
});
