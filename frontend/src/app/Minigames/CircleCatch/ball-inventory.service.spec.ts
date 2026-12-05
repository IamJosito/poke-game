import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BallInventoryService, LAST_BALL_KEY } from './ball-inventory.service';
import { BALLS } from './balls/ball-catalog';

describe('BallInventoryService', () => {
  afterEach(() => localStorage.clear());

  function setup(platform = 'browser') {
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: platform }] });
    return TestBed.inject(BallInventoryService);
  }

  it('gives every ball, starting with a Poké Ball', () => {
    const inventory = setup();

    expect(inventory.balls()).toBe(BALLS);
    expect(inventory.lastThrown().name).toBe('poke-ball');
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
});
