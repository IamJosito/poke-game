import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AUTH_URL } from '../services/auth.service';
import { CAPTURES_URL } from '../services/capture.service';
import { GUEST_PROGRESS_KEY, GuestProgressService } from '../services/guest-progress.service';
import { SessionStorageService } from '../services/session-storage.service';
import { WALLET_URL } from '../services/wallet.service';
import { ASH_SESSION, storeSession } from '../testing/session';
import { PatchNotesService } from '../PatchNotes/patch-notes.service';
import { authErrorKey, AuthStore } from './auth.store';

describe('AuthStore', () => {
  afterEach(() => localStorage.clear());

  function setup() {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const store = TestBed.inject(AuthStore);
    const http = TestBed.inject(HttpTestingController);
    const state = () => ({
      user: store.user(),
      isLoggedIn: store.isLoggedIn(),
      pending: store.pending(),
      error: store.error(),
    });
    return { store, http, router, state, session: TestBed.inject(SessionStorageService) };
  }

  it('logs in, keeps the session and closes the dialog', async () => {
    const { store, http, router, state, session } = setup();
    store.openLogin();

    const login = store.login({ username: 'ash', password: 'pikachu-1234' });
    expect(state()).toMatchSnapshot('pending');

    const request = http.expectOne(`${AUTH_URL}/login`);
    expect(request.request.body).toEqual({ username: 'ash', password: 'pikachu-1234' });
    request.flush(ASH_SESSION);

    expect(await login).toBe(true);
    expect(state()).toMatchSnapshot('logged in');
    expect(session.token()).toBe('ash-token');
    expect(store.dialog()).toBeNull();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('opens, switches and closes the dialog, forgetting the last error', async () => {
    const { store, http } = setup();

    store.openLogin();
    expect(store.dialog()).toBe('login');
    const login = store.login({ username: 'ash', password: 'wrong' });
    http
      .expectOne(`${AUTH_URL}/login`)
      .flush({ error: 'invalid username or password' }, { status: 401, statusText: 'No' });
    await login;
    expect(store.error()).not.toBeNull();

    store.openRegister();
    expect(store.dialog()).toBe('register');
    expect(store.error()).toBeNull();

    store.closeDialog();
    expect(store.dialog()).toBeNull();
  });

  it('registers and logs in at once', async () => {
    const { store, http, state } = setup();

    const register = store.register({ username: 'ash', email: 'ash@example.com', password: 'x' });
    http.expectOne(`${AUTH_URL}/register`).flush(ASH_SESSION, { status: 201, statusText: 'OK' });

    expect(await register).toBe(true);
    expect(state().isLoggedIn).toBe(true);
  });

  it('opens the patch notes after a login when the version is new, and only once', async () => {
    const { store, http } = setup();
    const patchNotes = TestBed.inject(PatchNotesService);

    const login = store.login({ username: 'ash', password: 'pikachu-1234' });
    http.expectOne(`${AUTH_URL}/login`).flush(ASH_SESSION);
    await login;
    expect(patchNotes.open()).toBe(true);
    expect(patchNotes.announced()).toBe(true);

    patchNotes.close();
    const again = store.login({ username: 'ash', password: 'pikachu-1234' });
    http.expectOne(`${AUTH_URL}/login`).flush(ASH_SESSION);
    await again;
    expect(patchNotes.open()).toBe(false);
  });

  it('does not show the patch notes to a new account', async () => {
    const { store, http } = setup();

    const register = store.register({ username: 'ash', email: 'ash@example.com', password: 'x' });
    http.expectOne(`${AUTH_URL}/register`).flush(ASH_SESSION, { status: 201, statusText: 'OK' });
    await register;

    expect(TestBed.inject(PatchNotesService).open()).toBe(false);
  });

  it('shows why a login failed and clears it on demand', async () => {
    const { store, http, state } = setup();

    const login = store.login({ username: 'ash', password: 'wrong' });
    http
      .expectOne(`${AUTH_URL}/login`)
      .flush({ error: 'invalid username or password' }, { status: 401, statusText: 'No' });

    expect(await login).toBe(false);
    expect(state()).toMatchSnapshot();
    store.clearError();
    expect(store.error()).toBeNull();
  });

  it('refreshes a stored session and drops it when the API rejects it', async () => {
    storeSession();
    const { store, http, session } = setup();

    http.expectOne(`${AUTH_URL}/me`).flush({ id: 1, username: 'Ash' });
    await vi.waitFor(() => expect(session.user()?.username).toBe('Ash'));

    const refresh = store.refresh();
    http.expectOne(`${AUTH_URL}/me`).flush('', { status: 500, statusText: 'Error' });
    await refresh;
    expect(session.token()).toBe('ash-token');
  });

  it('logs out even when the API cannot be reached', async () => {
    storeSession();
    const { store, http, router, state } = setup();
    http.expectOne(`${AUTH_URL}/me`).flush(ASH_SESSION.user);

    const logout = store.logout();
    http.expectOne(`${AUTH_URL}/logout`).error(new ProgressEvent('offline'));
    await logout;

    expect(state()).toMatchSnapshot();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/');
  });

  const guestCopy = (id: number, pokemonId: number) => ({
    id,
    pokemonId,
    capturedAt: '2026-12-07T10:00:00.000Z',
    box: 1,
    slot: id - 1,
    protected: false,
  });
  const storeGuest = (trainer = {}) =>
    localStorage.setItem(
      GUEST_PROGRESS_KEY,
      JSON.stringify({
        copies: [guestCopy(1, 25), { ...guestCopy(2, 4), protected: true }],
        trainer,
      }),
    );

  it('moves what was caught without an account to the account before the session starts', async () => {
    storeGuest();
    const { store, http, session } = setup();
    const guest = TestBed.inject(GuestProgressService);

    const login = store.login({ username: 'ash', password: 'pikachu-1234' });
    http.expectOne(`${AUTH_URL}/login`).flush(ASH_SESSION);
    let request!: TestRequest;
    await vi.waitFor(() => {
      request = http.expectOne(`${CAPTURES_URL}/import`);
    });
    expect(request.request.body).toEqual({ pokemonIds: [25, 4], protectedIndexes: [1] });
    expect(request.request.headers.get('Authorization')).toBe('Bearer ash-token');
    expect(session.token()).toBeNull();

    request.flush({ copies: [], boxSize: 30 });
    expect(await login).toBe(true);
    expect(session.token()).toBe('ash-token');
    expect(guest.copies()).toEqual([]);
  });

  it('keeps the copies in the browser when they cannot be moved', async () => {
    storeGuest();
    const { store, http, session } = setup();
    const guest = TestBed.inject(GuestProgressService);

    const login = store.login({ username: 'ash', password: 'pikachu-1234' });
    http.expectOne(`${AUTH_URL}/login`).flush(ASH_SESSION);
    let request!: TestRequest;
    await vi.waitFor(() => {
      request = http.expectOne(`${CAPTURES_URL}/import`);
    });
    request.flush('', { status: 500, statusText: 'Error' });

    expect(await login).toBe(true);
    expect(session.token()).toBe('ash-token');
    expect(guest.copies()).toHaveLength(2);
  });

  it('does not ask for an import when nothing was caught', async () => {
    const { store, http } = setup();

    const login = store.login({ username: 'ash', password: 'pikachu-1234' });
    http.expectOne(`${AUTH_URL}/login`).flush(ASH_SESSION);

    expect(await login).toBe(true);
    http.expectNone(`${CAPTURES_URL}/import`);
  });

  it('moves the money earned without an account to the account before the session starts', async () => {
    localStorage.setItem(
      GUEST_PROGRESS_KEY,
      JSON.stringify({
        copies: [],
        trainer: {},
        wallet: { pokedollars: 800, shinyTokens: 1, token: 'signed' },
      }),
    );
    const { store, http, session } = setup();
    const guest = TestBed.inject(GuestProgressService);

    const login = store.login({ username: 'ash', password: 'pikachu-1234' });
    http.expectOne(`${AUTH_URL}/login`).flush(ASH_SESSION);
    let request!: TestRequest;
    await vi.waitFor(() => {
      request = http.expectOne(`${WALLET_URL}/import`);
    });
    expect(request.request.body).toEqual({ token: 'signed' });
    expect(request.request.headers.get('Authorization')).toBe('Bearer ash-token');
    expect(session.token()).toBeNull();

    request.flush({
      earned: { pokedollars: 800, shinyTokens: 1, firstCaptureBonus: 0 },
      wallet: { pokedollars: 1300, shinyTokens: 1 },
    });
    expect(await login).toBe(true);
    expect(guest.wallet()).toBeNull();
  });

  it('gives a new account the look chosen without one', async () => {
    storeGuest({ trainerSprite: 'lyra' });
    const { store, http } = setup();
    const guest = TestBed.inject(GuestProgressService);

    const register = store.register({ username: 'ash', email: 'ash@example.com', password: 'x' });
    http.expectOne(`${AUTH_URL}/register`).flush(ASH_SESSION, { status: 201, statusText: 'OK' });
    let request!: TestRequest;
    await vi.waitFor(() => {
      request = http.expectOne(`${CAPTURES_URL}/import`);
    });
    request.flush({ copies: [], boxSize: 30 });
    await register;

    const patch = http.expectOne((candidate) => candidate.method === 'PATCH');
    expect(patch.request.body).toEqual({ trainerSprite: 'lyra' });
    expect(guest.trainer()).toEqual({});
  });

  it('only reminds a trainer without an account who has something to lose, once', () => {
    const { store } = setup();
    const guest = TestBed.inject(GuestProgressService);
    expect(store.showGuestNotice()).toBe(false);

    guest.setCopies([guestCopy(1, 25)]);
    expect(store.showGuestNotice()).toBe(true);

    store.dismissGuestNotice();
    expect(store.showGuestNotice()).toBe(false);
  });

  it('turns API errors into messages', () => {
    const error = (status: number, body: unknown = null) =>
      authErrorKey(new HttpErrorResponse({ status, error: body }));

    expect({
      offline: error(0),
      invalid: error(400, { error: 'email is not valid' }),
      invalidWithoutBody: error(400),
      unauthorized: error(401),
      conflict: error(409),
      server: error(500),
      unknown: authErrorKey(new Error('boom')),
    }).toMatchSnapshot();
  });
});
