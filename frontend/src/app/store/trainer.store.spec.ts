import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { GUEST_PROGRESS_KEY, GuestProgressService } from '../services/guest-progress.service';
import { TRAINER_URL } from '../services/trainer.service';
import { ASH_SESSION, storeSession } from '../testing/session';
import { TrainerStore } from './trainer.store';

describe('TrainerStore', () => {
  afterEach(() => localStorage.clear());

  function setup(loggedIn: boolean) {
    storeSession(
      loggedIn ? { ...ASH_SESSION, user: { ...ASH_SESSION.user, trainerSprite: 'red' } } : null,
    );
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    return { store: TestBed.inject(TrainerStore), http: TestBed.inject(HttpTestingController) };
  }

  it('shows the look of the account and saves a change once the API has', async () => {
    const { store, http } = setup(true);
    expect(store.spriteId()).toBe('red');

    const change = store.change({ trainerSprite: 'lyra' });
    store.change({ cardStyle: 'night' });
    expect(store.saving()).toBe(true);
    const request = http.expectOne(TRAINER_URL);
    expect(request.request.body).toEqual({ trainerSprite: 'lyra' });
    request.flush({ ...ASH_SESSION.user, trainerSprite: 'lyra', cardStyle: null });
    await change;

    expect(store.spriteId()).toBe('lyra');
    expect(store.saving()).toBe(false);
    http.verify();
  });

  it('tells when the API could not save the change', async () => {
    const { store, http } = setup(true);

    const change = store.change({ cardStyle: 'night' });
    http.expectOne(TRAINER_URL).flush('', { status: 500, statusText: 'Error' });
    await change;

    expect(store.saveError()).toBe('errors.saveTrainer');
    store.dismissError();
    expect(store.saveError()).toBeNull();
  });

  it('keeps the look in this browser without an account', async () => {
    const { store, http } = setup(false);
    expect(store.cardStyleId()).toBeNull();

    await store.change({ trainerSprite: 'lyra', cardStyle: 'night' });

    expect(store.spriteId()).toBe('lyra');
    expect(store.cardStyleId()).toBe('night');
    expect(TestBed.inject(GuestProgressService).trainer()).toEqual({
      trainerSprite: 'lyra',
      cardStyle: 'night',
    });
    expect(localStorage.getItem(GUEST_PROGRESS_KEY)).toContain('lyra');
    http.verify();
  });
});
