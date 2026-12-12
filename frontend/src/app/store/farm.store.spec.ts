import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { FARM_URL } from '../services/farm.service';
import { SessionStorageService } from '../services/session-storage.service';
import { farmOf, flushFarm } from '../testing/farm';
import { settle } from '../testing/inventory';
import { ASH_SESSION, storeSession } from '../testing/session';
import { FarmStore } from './farm.store';

describe('FarmStore', () => {
  afterEach(() => {
    localStorage.clear();
    vi.useRealTimers();
  });

  function setup(loggedIn = true) {
    storeSession(loggedIn ? ASH_SESSION : null);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const store = TestBed.inject(FarmStore);
    const http = TestBed.inject(HttpTestingController);
    return { store, http };
  }

  async function shown() {
    const context = setup();
    context.store.show();
    TestBed.tick();
    await flushFarm(context.http);
    TestBed.tick();
    return context;
  }

  const fail = (status: number) => [null, { status, statusText: 'Error' }] as const;

  it('counts down on its own, without asking the server again', async () => {
    vi.useFakeTimers();
    const { store, http } = await shown();
    expect(store.readyCount()).toBe(2);
    expect(store.freeSlots()).toBe(4);
    expect(store.trees()[2]).toMatchSnapshot('growing');

    await vi.advanceTimersByTimeAsync(200_000);
    expect(store.trees()[2]).toMatchSnapshot('grown');
    expect(store.readyCount()).toBe(3);

    await vi.advanceTimersByTimeAsync(600_000);
    expect(store.readyCount()).toBe(7);
    http.expectNone(FARM_URL);
  });

  it('asks again each time a screen needs it', async () => {
    const { store, http } = await shown();

    store.show();
    await flushFarm(http, { workers: [] });

    expect(store.workers()).toEqual([]);
  });

  it('asks for nothing without a session, and forgets the farm of the previous one', async () => {
    const guest = setup(false);
    guest.store.show();
    TestBed.tick();
    await settle();
    guest.http.expectNone(FARM_URL);
    await expect(guest.store.addWorkers([1])).resolves.toBe('failed');
    await expect(guest.store.collect(0)).resolves.toEqual({ status: 'failed' });

    TestBed.resetTestingModule();
    const { store } = await shown();
    TestBed.inject(SessionStorageService).clear();
    TestBed.tick();
    expect(store.loaded()).toBe(false);
  });

  it('says it failed only with nothing to show', async () => {
    const { store, http } = setup();
    store.show();
    TestBed.tick();
    await settle();
    http.expectOne(FARM_URL).flush(...fail(500));
    await settle();
    expect(store.failed()).toBe(true);
  });

  it('sends and takes out workers, and asks again when the server refuses', async () => {
    const { store, http } = await shown();

    const add = store.addWorkers([2, 3]);
    const request = http.expectOne(`${FARM_URL}/workers`);
    expect(request.request.body).toEqual({ copyIds: [2, 3] });
    request.flush(farmOf({ workers: [] }));
    await expect(add).resolves.toBe('done');

    const remove = store.removeWorker(1);
    await settle();
    http.expectOne(`${FARM_URL}/workers/1`).flush(...fail(404));
    await flushFarm(http);
    await expect(remove).resolves.toBe('rejected');
  });

  it('keeps what collecting leaves', async () => {
    const { store, http } = await shown();

    const one = store.collect(0);
    http.expectOne(`${FARM_URL}/trees/0/collect`).flush({
      collected: [{ itemId: 'red-apricorn', quantity: 3 }],
      farm: farmOf({ workers: [] }),
    });
    await expect(one).resolves.toEqual({
      status: 'collected',
      collected: [{ itemId: 'red-apricorn', quantity: 3 }],
    });
    expect(store.workers()).toEqual([]);

    const all = store.collectAll();
    await settle();
    http.expectOne(`${FARM_URL}/collect`).flush(...fail(500));
    await flushFarm(http);
    await expect(all).resolves.toEqual({ status: 'failed' });
  });
});
