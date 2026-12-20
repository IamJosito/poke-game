import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Reputation } from '../models/reputation.model';
import { REPUTATION_URL, REWARDS_URL } from '../services/reputation.service';
import { SessionStorageService } from '../services/session-storage.service';
import { rewardList } from '../testing/reputation';
import { storeSession } from '../testing/session';
import { ReputationStore } from './reputation.store';

const REPUTATION: Reputation = { level: 3, points: 40, next: 120 };

describe('ReputationStore', () => {
  afterEach(() => localStorage.clear());

  function setup({ session = true, platform = 'browser' } = {}) {
    storeSession(session ? undefined : null);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PLATFORM_ID, useValue: platform },
      ],
    });
    const store = TestBed.inject(ReputationStore);
    TestBed.tick();
    return { store, http: TestBed.inject(HttpTestingController) };
  }

  it('asks for the reputation only once something shows it, and again for each session', async () => {
    const { store, http } = setup();
    http.expectNone(REPUTATION_URL);

    store.show();
    TestBed.tick();
    http.expectOne(REPUTATION_URL).flush(REPUTATION);
    await vi.waitFor(() => expect(store.reputation()).toEqual(REPUTATION));
    expect(store.reputation()).toMatchSnapshot();
    await vi.waitFor(() => http.expectOne(REWARDS_URL).flush(rewardList()));
    await vi.waitFor(() => expect(store.pending()).toBe(2));

    TestBed.inject(SessionStorageService).save({
      token: 'misty-token',
      user: { id: 2, username: 'misty' },
    });
    TestBed.tick();
    expect(store.reputation()).toBeNull();
    expect(store.pending()).toBe(0);
    http.expectOne(REPUTATION_URL).flush('boom', { status: 500, statusText: 'Error' });
    await Promise.resolve();
    expect(store.reputation()).toBeNull();
    http.verify();
  });

  it('keeps the reputation a capture answered with, if there is an account', () => {
    const { store } = setup();
    store.receive(REPUTATION);
    expect(store.reputation()).toEqual(REPUTATION);

    store.receive(undefined);
    expect(store.reputation()).toEqual(REPUTATION);
  });

  it('asks again what is left to claim with each new level', async () => {
    const { store, http } = setup();
    store.show();
    TestBed.tick();
    http.expectOne(REPUTATION_URL).flush(REPUTATION);
    await vi.waitFor(() => http.expectOne(REWARDS_URL).flush(rewardList()));

    store.receive({ ...REPUTATION, points: 60 });
    http.expectNone(REWARDS_URL);

    store.receive({ level: 4, points: 0, next: 150 });
    http.expectOne(REWARDS_URL).flush(rewardList({ pending: 3 }));
    await vi.waitFor(() => expect(store.pending()).toBe(3));
    http.verify();
  });

  it('has no reputation without an account: nothing is asked for or kept', async () => {
    const { store, http } = setup({ session: false });
    store.show();
    TestBed.tick();
    store.receive(REPUTATION);
    await store.resetStreak();

    expect(store.reputation()).toBeNull();
    http.expectNone(REPUTATION_URL);
    http.verify();
  });

  it('loses the streak of the story, and a failure changes nothing', async () => {
    const { store, http } = setup();
    const done = store.resetStreak();
    http.expectOne(`${REPUTATION_URL}/streak/reset`).flush(null, { status: 204, statusText: 'No' });
    await done;

    const failed = store.resetStreak();
    http
      .expectOne(`${REPUTATION_URL}/streak/reset`)
      .flush('boom', { status: 500, statusText: 'Error' });
    await expect(failed).resolves.toBeUndefined();
  });

  it('does nothing on the server', async () => {
    const { store, http } = setup({ platform: 'server' });
    store.show();
    TestBed.tick();
    await store.resetStreak();
    http.verify();
  });
});
