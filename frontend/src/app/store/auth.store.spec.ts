import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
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
import { LanguageService } from '../services/language.service';
import { SESSION_STORAGE_KEY, SessionStorageService } from '../services/session-storage.service';
import { authInterceptor } from '../interceptors/auth.interceptor';
import { WALLET_URL } from '../services/wallet.service';
import { copyOf } from '../testing/captures';
import { ASH_SESSION, storeSession } from '../testing/session';
import { PatchNotesService } from '../PatchNotes/patch-notes.service';
import { ToastService } from '../shared/Toast/toast.service';
import { PendingRegistration } from '../models/auth.model';
import { authErrorKey, AuthStore } from './auth.store';

const PENDING: PendingRegistration = {
  registrationToken: 'registration-token',
  resendAfterSeconds: 60,
  expiresInSeconds: 600,
};

const ASH_REGISTRATION = { username: 'ash', email: 'ash@example.com', password: 'Pikachu-1234' };

describe('AuthStore', () => {
  afterEach(() => {
    localStorage.clear();
    vi.useRealTimers();
  });

  /** Asks for the code, then sends it. The verification may still be waiting for more requests */
  async function registerAndVerify(
    store: InstanceType<typeof AuthStore>,
    http: HttpTestingController,
  ): Promise<{ verified: Promise<boolean> }> {
    const register = store.register(ASH_REGISTRATION);
    http.expectOne(`${AUTH_URL}/register`).flush(PENDING, { status: 202, statusText: 'Accepted' });
    expect(await register).toBe(true);
    const verify = store.verifyCode('123456');
    http
      .expectOne(`${AUTH_URL}/register/verify`)
      .flush(ASH_SESSION, { status: 201, statusText: 'Created' });
    return { verified: verify };
  }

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
    expect(router.navigateByUrl).toHaveBeenNthCalledWith(1, '/login');
    expect(router.navigateByUrl).toHaveBeenLastCalledWith('/');
  });

  it('opens, switches and leaves the access screens, forgetting the last error', async () => {
    const { store, http, router } = setup();

    store.openLogin();
    expect(router.navigateByUrl).toHaveBeenLastCalledWith('/login');
    const login = store.login({ username: 'ash', password: 'wrong' });
    http
      .expectOne(`${AUTH_URL}/login`)
      .flush({ error: 'invalid username or password' }, { status: 401, statusText: 'No' });
    await login;
    expect(store.error()).not.toBeNull();

    store.openRegister();
    expect(router.navigateByUrl).toHaveBeenLastCalledWith('/register');
    expect(store.error()).toBeNull();

    store.openForgot();
    expect(router.navigateByUrl).toHaveBeenLastCalledWith('/login/forgot');

    store.closeDialog();
    expect(router.navigateByUrl).toHaveBeenLastCalledWith('/');
  });

  it('asks for a code and creates the account with it', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-07T10:00:00Z'));
    const { store, http, state } = setup();
    store.openRegister();

    const register = store.register(ASH_REGISTRATION);
    const request = http.expectOne(`${AUTH_URL}/register`);
    // The code is emailed in the language of the app
    expect(request.request.body).toEqual({ ...ASH_REGISTRATION, language: 'en' });
    request.flush(PENDING, { status: 202, statusText: 'Accepted' });
    expect(await register).toBe(true);
    expect(state().isLoggedIn).toBe(false);
    expect(store.verification()).toEqual({
      registrationToken: 'registration-token',
      email: 'ash@example.com',
      resendAt: Date.parse('2026-12-07T10:01:00Z'),
    });

    const verify = store.verifyCode('123456');
    const verification = http.expectOne(`${AUTH_URL}/register/verify`);
    expect(verification.request.body).toEqual({
      registrationToken: 'registration-token',
      code: '123456',
    });
    verification.flush(ASH_SESSION, { status: 201, statusText: 'Created' });

    expect(await verify).toBe(true);
    expect(state().isLoggedIn).toBe(true);
    expect(store.verification()).toBeNull();
  });

  it('keeps the code step when the code is wrong, and goes back to the form on demand', async () => {
    const { store, http, state } = setup();

    const register = store.register(ASH_REGISTRATION);
    http.expectOne(`${AUTH_URL}/register`).flush(PENDING, { status: 202, statusText: 'Accepted' });
    await register;
    const verify = store.verifyCode('000000');
    http
      .expectOne(`${AUTH_URL}/register/verify`)
      .flush({ error: 'code is not valid' }, { status: 400, statusText: 'Bad Request' });

    expect(await verify).toBe(false);
    expect(state().error).toBe('errors.invalidCode');
    expect(store.verification()).not.toBeNull();

    store.editRegistration();
    expect(store.verification()).toBeNull();
    expect(state().error).toBeNull();
    expect(await store.verifyCode('123456')).toBe(false);
    expect(await store.resendCode()).toBe(false);
    http.verify();
  });

  it('does not leave the form when the code cannot be sent', async () => {
    const { store, http, state } = setup();

    const register = store.register(ASH_REGISTRATION);
    http
      .expectOne(`${AUTH_URL}/register`)
      .flush({ error: 'username already in use' }, { status: 409, statusText: 'Conflict' });

    expect(await register).toBe(false);
    expect(state().error).toBe('errors.usernameTaken');
    expect(store.verification()).toBeNull();
  });

  it('sends another code and follows the wait the API asks for', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-07T10:00:00Z'));
    const { store, http, state } = setup();
    TestBed.inject(LanguageService).use('es');
    const register = store.register(ASH_REGISTRATION);
    http.expectOne(`${AUTH_URL}/register`).flush(PENDING, { status: 202, statusText: 'Accepted' });
    await register;

    vi.setSystemTime(new Date('2026-12-07T10:01:00Z'));
    const resend = store.resendCode();
    const request = http.expectOne(`${AUTH_URL}/register/resend`);
    expect(request.request.body).toEqual({
      registrationToken: 'registration-token',
      email: 'ash@example.com',
      language: 'es',
    });
    request.flush(PENDING, { status: 202, statusText: 'Accepted' });
    expect(await resend).toBe(true);
    expect(store.codeResent()).toBe(true);
    expect(store.verification()?.resendAt).toBe(Date.parse('2026-12-07T10:02:00Z'));

    const tooSoon = store.resendCode();
    http
      .expectOne(`${AUTH_URL}/register/resend`)
      .flush(
        { error: 'too many codes asked for, try again later', retryAfterSeconds: 3000 },
        { status: 429, statusText: 'Too Many Requests' },
      );
    expect(await tooSoon).toBe(false);
    expect(state().error).toBe('errors.tooManyCodes');
    expect(store.codeResent()).toBe(false);
    expect(store.verification()?.resendAt).toBe(Date.parse('2026-12-07T10:51:00Z'));

    const offline = store.resendCode();
    http.expectOne(`${AUTH_URL}/register/resend`).error(new ProgressEvent('error'));
    expect(await offline).toBe(false);
    expect(state().error).toBe('errors.offline');
    expect(store.verification()?.resendAt).toBe(Date.parse('2026-12-07T10:51:00Z'));

    store.closeDialog();
    expect(store.verification()).toBeNull();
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

    expect(await (await registerAndVerify(store, http)).verified).toBe(true);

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

  const guestCopy = (id: number, pokemonId: number) =>
    copyOf({
      id,
      pokemonId,
      capturedAt: '2026-12-07T10:00:00.000Z',
      slot: id - 1,
      seal: `seal-${id}`,
    });
  const storeGuest = (trainer = {}) =>
    localStorage.setItem(
      GUEST_PROGRESS_KEY,
      JSON.stringify({
        copies: [
          // In the team, with a nickname, which go to the account too
          {
            ...guestCopy(1, 25),
            shiny: true,
            box: null,
            slot: null,
            teamSlot: 0,
            nickname: 'Sparky',
          },
          { ...guestCopy(2, 4), protected: true },
        ],
        trainer,
      }),
    );

  it('treats a session of a deleted account as a guest, keeping what was caught without one', async () => {
    storeSession();
    storeGuest({ trainerSprite: 'lyra' });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    const store = TestBed.inject(AuthStore);
    const http = TestBed.inject(HttpTestingController);
    const guest = TestBed.inject(GuestProgressService);

    http.expectOne(`${AUTH_URL}/me`).flush('', { status: 401, statusText: 'Unauthorized' });

    await vi.waitFor(() => expect(store.isLoggedIn()).toBe(false));
    expect(store.user()).toBeNull();
    expect(store.error()).toBeNull();
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
    expect(guest.copies()).toHaveLength(2);
    expect(guest.trainer()).toEqual({ trainerSprite: 'lyra' });
    expect(store.showGuestNotice()).toBe(true);
  });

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
    expect(request.request.body).toEqual({
      copies: [
        { seal: 'seal-1', protected: false, nickname: 'Sparky', teamSlot: 0 },
        { seal: 'seal-2', protected: true, nickname: null, teamSlot: null },
      ],
    });
    expect(request.request.headers.get('Authorization')).toBe('Bearer ash-token');
    expect(session.token()).toBeNull();

    request.flush({ notStored: 0, notStoredSeals: [] });
    expect(await login).toBe(true);
    expect(session.token()).toBe('ash-token');
    expect(guest.copies()).toEqual([]);
  });

  it('keeps in the browser only the copies the account could not store, and says how many', async () => {
    storeGuest();
    const { store, http, session } = setup();
    const guest = TestBed.inject(GuestProgressService);

    const login = store.login({ username: 'ash', password: 'pikachu-1234' });
    http.expectOne(`${AUTH_URL}/login`).flush(ASH_SESSION);
    let request!: TestRequest;
    await vi.waitFor(() => {
      request = http.expectOne(`${CAPTURES_URL}/import`);
    });
    // The Pikachu fits in the account, the Charmander does not
    request.flush({ notStored: 1, notStoredSeals: ['seal-2'] });

    expect(await login).toBe(true);
    expect(session.token()).toBe('ash-token');
    expect(guest.copies().map(({ seal }) => seal)).toEqual(['seal-2']);
    expect({
      leftInBrowser: guest.copies().map(({ pokemonId, seal }) => ({ pokemonId, seal })),
      notices: TestBed.inject(ToastService)
        .toasts()
        .map(({ ok, message }) => ({ ok, message })),
    }).toMatchSnapshot();
  });

  it('claims the guest wallet before moving the copies to the account', async () => {
    localStorage.setItem(
      GUEST_PROGRESS_KEY,
      JSON.stringify({
        copies: [guestCopy(1, 25)],
        trainer: {},
        wallet: { pokedollars: 800, shinyTokens: 1, token: 'signed' },
      }),
    );
    const { store, http } = setup();
    const guest = TestBed.inject(GuestProgressService);

    const login = store.login({ username: 'ash', password: 'pikachu-1234' });
    http.expectOne(`${AUTH_URL}/login`).flush(ASH_SESSION);
    let wallet!: TestRequest;
    await vi.waitFor(() => {
      wallet = http.expectOne(`${WALLET_URL}/import`);
    });
    // The Pokémon of the starting batch are only taken once the wallet is claimed,
    // so no copy is sent before that
    http.expectNone(`${CAPTURES_URL}/import`);
    wallet.flush({
      earned: { pokedollars: 800, shinyTokens: 1, firstCaptureBonus: 0 },
      wallet: { pokedollars: 1300, shinyTokens: 1 },
    });

    let copies!: TestRequest;
    await vi.waitFor(() => {
      copies = http.expectOne(`${CAPTURES_URL}/import`);
    });
    copies.flush({ notStored: 0, notStoredSeals: [] });

    expect(await login).toBe(true);
    expect(guest.wallet()).toBeNull();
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

    const register = (await registerAndVerify(store, http)).verified;
    let request!: TestRequest;
    await vi.waitFor(() => {
      request = http.expectOne(`${CAPTURES_URL}/import`);
    });
    request.flush({ notStored: 0, notStoredSeals: [] });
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
      usernameTaken: error(409, { error: 'username already in use' }),
      expired: error(410),
      limited: error(429),
      loginLimited: error(429, { error: 'too many login attempts, try again later' }),
      emailQuota: error(503, { error: 'daily email limit reached, try again tomorrow' }),
      emailFailed: error(503, { error: 'email could not be sent, try again later' }),
      server: error(500),
      unknown: authErrorKey(new Error('boom')),
    }).toMatchSnapshot();
  });
});
