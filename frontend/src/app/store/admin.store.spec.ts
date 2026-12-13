import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { ADMIN_URL, AdminService } from '../services/admin.service';
import { AdminStore, ConfirmationCancelledError } from './admin.store';

const CONFIRM_URL = `${ADMIN_URL}/confirm`;
const USERS_URL = `${ADMIN_URL}/users`;
const LATER = '2999-01-01T00:00:00Z';

describe('AdminStore', () => {
  afterEach(() => vi.restoreAllMocks());

  function setup() {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    return {
      store: TestBed.inject(AdminStore),
      service: TestBed.inject(AdminService),
      http: TestBed.inject(HttpTestingController),
      navigate,
    };
  }

  function users(service: AdminService) {
    return () => service.users('');
  }

  it('lets a session that confirmed the password in, and asks the others for it', async () => {
    const { store, http } = setup();

    const confirmed = store.start();
    http.expectOne(CONFIRM_URL).flush({ expiresAt: LATER });
    await confirmed;
    expect(store.asking()).toBe(false);
    expect(store.confirmedUntil()).toBe(Date.parse(LATER));

    const expired = store.start();
    http.expectOne(CONFIRM_URL).flush({ expiresAt: '2000-01-01T00:00:00Z' });
    await expired;
    expect(store.asking()).toBe(true);
    expect(store.confirmedUntil()).toBeNull();

    const never = store.start();
    http.expectOne(CONFIRM_URL).flush({ expiresAt: null });
    await never;
    expect(store.asking()).toBe(true);
  });

  it('sends whoever is no longer an admin to the main menu', async () => {
    const { store, http, navigate } = setup();

    const start = store.start();
    http
      .expectOne(CONFIRM_URL)
      .flush({ error: 'admin role required' }, { status: 403, statusText: 'Forbidden' });
    await start;
    expect(navigate).toHaveBeenCalledWith('/');

    const offline = store.start();
    http.expectOne(CONFIRM_URL).error(new ProgressEvent('error'));
    await offline;
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it('tells a wrong password and a blocked one apart', async () => {
    const { store, http } = setup();

    const wrong = store.confirm('Wrong-1234');
    expect(store.pending()).toBe(true);
    http
      .expectOne(CONFIRM_URL)
      .flush({ error: 'wrong password' }, { status: 400, statusText: 'Bad Request' });
    expect(await wrong).toBe(false);
    expect(store.error()).toBe('adminConfirm.wrongPassword');
    expect(store.pending()).toBe(false);

    const blocked = store.confirm('Pikachu-1234');
    http
      .expectOne(CONFIRM_URL)
      .flush(
        { error: 'too many wrong passwords, try again later', retryAfterSeconds: 900 },
        { status: 429, statusText: 'Too Many Requests' },
      );
    expect(await blocked).toBe(false);
    expect(store.error()).toBe('errors.tooManyPasswords');
  });

  it('leaves the panel when the account lost the role while confirming', async () => {
    const { store, http, navigate } = setup();

    const confirm = store.confirm('Pikachu-1234');
    http
      .expectOne(CONFIRM_URL)
      .flush({ error: 'admin role required' }, { status: 403, statusText: 'Forbidden' });

    expect(await confirm).toBe(false);
    expect(navigate).toHaveBeenCalledWith('/');
  });

  it('asks for the password when the API needs it, and then sends the request again', async () => {
    const { store, service, http } = setup();

    const page = store.run(users(service));
    http
      .expectOne((request) => request.url === USERS_URL)
      .flush(
        { error: 'confirm your password first' },
        { status: 428, statusText: 'Precondition Required' },
      );
    await vi.waitFor(() => expect(store.asking()).toBe(true));

    const confirm = store.confirm('Pikachu-1234');
    http.expectOne(CONFIRM_URL).flush({ expiresAt: LATER });
    expect(await confirm).toBe(true);
    expect(store.asking()).toBe(false);

    await vi.waitFor(() =>
      http.expectOne((request) => request.url === USERS_URL).flush({ users: [], total: 0 }),
    );
    expect(await page).toEqual({ users: [], total: 0 });
  });

  it('gives up the waiting requests when the dialog is closed, and leaves the panel', async () => {
    const { store, service, http, navigate } = setup();

    const page = store.run(users(service));
    http
      .expectOne((request) => request.url === USERS_URL)
      .flush(
        { error: 'confirm your password first' },
        { status: 428, statusText: 'Precondition Required' },
      );
    await vi.waitFor(() => expect(store.asking()).toBe(true));

    await store.cancel();

    await expect(page).rejects.toBeInstanceOf(ConfirmationCancelledError);
    expect(store.asking()).toBe(false);
    expect(navigate).toHaveBeenCalledWith('/');
  });

  it('passes other errors on, and leaves the panel on a 403', async () => {
    const { store, service, http, navigate } = setup();

    const failing = store.run(users(service));
    http
      .expectOne((request) => request.url === USERS_URL)
      .flush('', { status: 500, statusText: 'Error' });
    await expect(failing).rejects.toMatchObject({ status: 500 });
    expect(navigate).not.toHaveBeenCalled();

    const forbidden = store.run(users(service));
    http
      .expectOne((request) => request.url === USERS_URL)
      .flush('', { status: 403, statusText: 'Forbidden' });
    await expect(forbidden).rejects.toMatchObject({ status: 403 });
    expect(navigate).toHaveBeenCalledWith('/');
  });
  it('passes a saved batch to the resources screen only once', () => {
    const { store } = setup();
    const resources = [{ itemId: 'poke-ball', quantity: 2 }];

    store.loadIntoBatch(resources);

    expect(store.takeLoadedBatch()).toEqual(resources);
    expect(store.takeLoadedBatch()).toBeNull();
  });
});
