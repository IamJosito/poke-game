import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { REDUCED_MOTION } from '../reduced-motion';
import { SoundService } from '../../sound/sound.service';
import { coinsFor, MoneyEffectsService } from './money-effects.service';

type Flight = { onfinish: (() => void) | null; oncancel: (() => void) | null };

describe('MoneyEffectsService', () => {
  const animateBefore = Element.prototype.animate;

  afterEach(() => {
    Element.prototype.animate = animateBefore;
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  function setup({ reduced = false, platform = 'browser' } = {}) {
    TestBed.configureTestingModule({
      providers: [
        { provide: REDUCED_MOTION, useValue: () => reduced },
        { provide: PLATFORM_ID, useValue: platform },
      ],
    });
    const play = vi.spyOn(TestBed.inject(SoundService), 'play');
    const flights: Flight[] = [];
    const animate = vi.fn(() => {
      const flight: Flight = { onfinish: null, oncancel: null };
      flights.push(flight);
      return flight as unknown as Animation;
    });
    Element.prototype.animate = animate;
    const wallet = document.createElement('div');
    document.body.appendChild(wallet);
    const effects = TestBed.inject(MoneyEffectsService);
    effects.attach(wallet);
    const coins = () => document.querySelectorAll('.money-coin');
    return { effects, play, animate, flights, wallet, coins };
  }

  it('shows bigger amounts with more coins, never too many', () => {
    expect([0, 1, 300, 1200, 3000, 50000].map(coinsFor)).toMatchSnapshot();
  });

  it('flies coins and shiny tokens into the wallet with a sound, and clears them as they land', () => {
    const { effects, play, coins, flights } = setup();

    effects.earn(600, 1);

    expect(play).toHaveBeenCalledWith('coins');
    expect(coins()).toHaveLength(6);
    expect(document.querySelectorAll('.money-coin--shiny')).toHaveLength(1);
    flights.forEach((flight, index) => (index % 2 ? flight.onfinish!() : flight.oncancel!()));
    expect(coins()).toHaveLength(0);
  });

  it('starts from what paid when it is given', () => {
    const { effects, coins } = setup();
    const from = document.createElement('button');

    effects.earn(300, 0, from);

    expect(coins()).toHaveLength(4);
  });

  it('does nothing when nothing was earned', () => {
    const { effects, play, coins } = setup();

    effects.earn(0, 0);

    expect(play).not.toHaveBeenCalled();
    expect(coins()).toHaveLength(0);
  });

  it('only plays the sound without motion, without a wallet on screen or on the server', () => {
    const reduced = setup({ reduced: true });
    reduced.effects.earn(600);
    reduced.effects.spend(document.createElement('div'), 600);
    expect(reduced.play.mock.calls).toEqual([['coins'], ['purchase']]);
    expect(reduced.animate).not.toHaveBeenCalled();
    TestBed.resetTestingModule();

    const detached = setup();
    detached.effects.detach(document.createElement('div'));
    detached.effects.detach(detached.wallet);
    detached.effects.earn(600);
    expect(detached.coins()).toHaveLength(0);
    TestBed.resetTestingModule();

    const server = setup({ platform: 'server' });
    server.effects.earn(600);
    expect(server.coins()).toHaveLength(0);
  });

  it('makes what was bought shine and sends coins out of the wallet towards it', () => {
    const { effects, play, animate, coins } = setup();
    const item = document.createElement('article');

    effects.spend(item, 1000);

    expect(play).toHaveBeenCalledWith('purchase');
    expect(animate.mock.contexts[0]).toBe(item);
    expect(coins()).toHaveLength(6);
  });

  it('removes the coins at once where elements cannot be animated', () => {
    const { effects, coins } = setup();
    Element.prototype.animate = undefined as unknown as Element['animate'];

    effects.earn(600);
    effects.spend(document.createElement('div'), 600);

    expect(coins()).toHaveLength(0);
  });
});
