import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { BALLS } from '../Minigames/CircleCatch/balls/ball-catalog';
import { EFFECTS_URL, THROWS_URL } from '../services/effect.service';
import { flushEffects } from '../testing/effects';
import { settle } from '../testing/inventory';
import { ASH_SESSION, storeSession } from '../testing/session';
import { EffectStore } from './effect.store';

describe('EffectStore', () => {
  afterEach(() => localStorage.clear());

  function setup(loggedIn = true) {
    storeSession(loggedIn ? ASH_SESSION : null);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const store = TestBed.inject(EffectStore);
    const http = TestBed.inject(HttpTestingController);
    return { store, http };
  }

  const named = (name: string) => BALLS.find((ball) => ball.name === name)!;

  it('asks for nothing until something needs it', () => {
    const { store, http } = setup();
    TestBed.tick();

    expect(store.loaded()).toBe(false);
    http.expectNone(EFFECTS_URL);
  });

  it('never asks for visitors, who throw every ball like the Poké Ball', () => {
    const { store, http } = setup(false);
    store.show();
    TestBed.tick();

    http.expectNone(EFFECTS_URL);
    expect(store.effectFor('ultra-ball').name).toBe('poke-ball');
  });

  it('throws each ball with the effect chosen if it is still owned, or else the default', async () => {
    const { store, http } = setup();
    store.show();
    TestBed.tick();
    await flushEffects(
      http,
      ['poke-ball', 'master-ball'],
      [
        { ballType: 'great-ball', effectId: 'master-ball' },
        { ballType: 'ultra-ball', effectId: 'dusk-ball' },
      ],
    );

    expect(store.loaded()).toBe(true);
    expect(store.effectFor('great-ball')).toBe(named('master-ball'));
    expect(store.effectIdFor('great-ball')).toBe('master-ball');
    // Not owned (any more): the default
    expect(store.effectFor('ultra-ball')).toBe(named('poke-ball'));
    expect(store.effectIdFor('safari-ball')).toBe('poke-ball');
  });

  it('keeps the effect the server saved, and says why it did not', async () => {
    const { store, http } = setup();
    store.show();
    TestBed.tick();
    await flushEffects(http, ['poke-ball', 'master-ball']);

    const saved = store.choose('great-ball', 'master-ball');
    await settle();
    const request = http.expectOne(THROWS_URL);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ ballType: 'great-ball', effectId: 'master-ball' });
    request.flush({ ballType: 'great-ball', effectId: 'master-ball' });
    expect(await saved).toBe('set');
    expect(store.effectIdFor('great-ball')).toBe('master-ball');

    for (const [status, outcome] of [
      [409, 'notYours'],
      [404, 'unknown'],
      [500, 'failed'],
    ] as const) {
      const failed = store.choose('great-ball', 'dusk-ball');
      await settle();
      http.expectOne(THROWS_URL).flush(null, { status, statusText: 'Error' });
      expect(await failed).toBe(outcome);
    }
    expect(store.effectIdFor('great-ball')).toBe('master-ball');
  });
});
