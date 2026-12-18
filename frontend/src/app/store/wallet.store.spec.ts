import { PLATFORM_ID } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Earnings } from '../models/wallet.model';
import { GuestProgressService } from '../services/guest-progress.service';
import { SessionStorageService } from '../services/session-storage.service';
import { WALLET_URL } from '../services/wallet.service';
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
