import { PLATFORM_ID } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Earnings } from '../models/wallet.model';
import { GuestProgressService } from '../services/guest-progress.service';
import { SessionStorageService } from '../services/session-storage.service';
import { GUEST_WALLET_URL, WALLET_URL } from '../services/wallet.service';
import { storeSession } from '../testing/session';
import { WalletStore } from './wallet.store';

const EARNED: Earnings = { pokedollars: 800, shinyTokens: 1, firstCaptureBonus: 500 };

describe('WalletStore', () => {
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
    const store = TestBed.inject(WalletStore);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    const earned: Earnings[] = [];
    store.earned.subscribe((value) => earned.push(value));
    return { store, http, earned, guest: TestBed.inject(GuestProgressService) };
  }

  it('asks for the balance only once a wallet is on screen, and again for each session', async () => {
    const { store, http } = setup();
    http.expectNone(WALLET_URL);
    expect(store.wallet()).toEqual({ pokedollars: 0, shinyTokens: 0 });

    store.show();
    store.show();
    TestBed.tick();
    http.expectOne(WALLET_URL).flush({ pokedollars: 1200, shinyTokens: 2 });
    await vi.waitFor(() => expect(store.wallet().pokedollars).toBe(1200));
    expect(store.wallet()).toMatchSnapshot();

    const session = TestBed.inject(SessionStorageService);
    session.save({ token: 'misty-token', user: { id: 2, username: 'misty' } });
    TestBed.tick();
    expect(store.wallet().pokedollars).toBe(0);
    http.expectOne(WALLET_URL).flush('boom', { status: 500, statusText: 'Error' });
    await Promise.resolve();
    expect(store.wallet().pokedollars).toBe(0);
    http.verify();
  });

  it('keeps what the server paid the account, and tells only when something was earned', () => {
    const { store, earned } = setup();

    store.receive({ earned: EARNED, wallet: { pokedollars: 800, shinyTokens: 1 } });
    store.receive({
      earned: { pokedollars: 0, shinyTokens: 0, firstCaptureBonus: 0 },
      wallet: { pokedollars: 800, shinyTokens: 1 },
    });
    // An answer of a server older than the wallet changes nothing
    store.receive({});

    expect(store.wallet()).toEqual({ pokedollars: 800, shinyTokens: 1 });
    expect(earned).toEqual([EARNED]);
  });

  it('ignores what an account was paid once the session is over', () => {
    const { store, earned } = setup({ session: false });

    store.receive({ earned: EARNED, wallet: { pokedollars: 800, shinyTokens: 1 } });

    expect(store.wallet()).toEqual({ pokedollars: 0, shinyTokens: 0 });
    expect(earned).toEqual([]);
  });

  it('keeps the wallet of a guest signed by the server, sending it back with the next reward', async () => {
    const { store, http, earned, guest } = setup({ session: false });

    const first = store.guestCapture(25, true);
    const capture = http.expectOne(`${GUEST_WALLET_URL}/captures`);
    expect(capture.request.body).toEqual({ pokemonId: 25, shiny: true });
    capture.flush({ earned: EARNED, wallet: { pokedollars: 800, shinyTokens: 1 }, token: 'one' });
    await first;

    const second = store.guestArcade(2);
    const arcade = http.expectOne(`${GUEST_WALLET_URL}/arcade`);
    expect(arcade.request.body).toEqual({ captures: 2, token: 'one' });
    arcade.flush({
      earned: { pokedollars: 100, shinyTokens: 0, firstCaptureBonus: 0 },
      wallet: { pokedollars: 900, shinyTokens: 1 },
      token: 'two',
    });
    await second;

    expect(store.wallet()).toEqual({ pokedollars: 900, shinyTokens: 1 });
    expect(guest.wallet()?.token).toBe('two');
    expect(earned.map(({ pokedollars }) => pokedollars)).toEqual([800, 100]);
  });

  it('pays a guest nothing when the server cannot be reached or on the server', async () => {
    const offline = setup({ session: false });
    const capture = offline.store.guestCapture(25, false);
    offline.http
      .expectOne(`${GUEST_WALLET_URL}/captures`)
      .flush('boom', { status: 500, statusText: 'Error' });
    await capture;
    expect(offline.guest.wallet()).toBeNull();
    TestBed.resetTestingModule();

    const server = setup({ session: false, platform: 'server' });
    await server.store.guestCapture(25, false);
    server.http.verify();
  });

  it('drops a reward of a guest that logged in meanwhile', async () => {
    const { store, http, guest } = setup({ session: false });

    const capture = store.guestCapture(25, false);
    TestBed.inject(SessionStorageService).save({
      token: 'ash-token',
      user: { id: 1, username: 'ash' },
    });
    http
      .expectOne(`${GUEST_WALLET_URL}/captures`)
      .flush({ earned: EARNED, wallet: { pokedollars: 800, shinyTokens: 1 }, token: 'one' });
    await capture;

    expect(guest.wallet()).toBeNull();
  });

  it.each([
    { status: 409, kept: false },
    { status: 400, kept: false },
    { status: 500, kept: true },
  ])(
    'keeps the guest wallet after an import that fails with $status: $kept',
    async ({ status, kept }) => {
      const { store, http, guest } = setup({ session: false });
      guest.setWallet({ pokedollars: 300, shinyTokens: 0, token: 'signed' });

      const importing = store.importGuest('ash-token');
      http.expectOne(`${WALLET_URL}/import`).flush('no', { status, statusText: 'Error' });
      await importing;

      expect(guest.wallet() !== null).toBe(kept);
    },
  );

  it('imports nothing without a guest wallet', async () => {
    const { store, http } = setup({ session: false });

    await store.importGuest('ash-token');

    http.verify();
  });
});
