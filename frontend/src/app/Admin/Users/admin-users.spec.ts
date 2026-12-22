import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AdminUser } from '../../models/admin.model';
import { ADMIN_URL } from '../../services/admin.service';
import { AUTH_URL } from '../../services/auth.service';
import { ToastService } from '../../shared/Toast/toast.service';
import { snapshotHtml } from '../../testing/html';
import { OAK_ADMIN_SESSION, storeSession } from '../../testing/session';
import { AdminStore } from '../../store/admin.store';
import { AdminUsersComponent, SEARCH_DELAY_MS } from './admin-users';

const USERS_URL = `${ADMIN_URL}/users`;

const OAK: AdminUser = { id: 7, username: 'oak', role: 'ADMIN' };
const ELM: AdminUser = { id: 8, username: 'elm', role: 'ADMIN' };
const MISTY: AdminUser = { id: 2, username: 'misty', role: 'TESTER' };
const BROCK: AdminUser = { id: 3, username: 'brock', role: 'USER' };

describe('AdminUsersComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  async function setup() {
    storeSession(OAK_ADMIN_SESSION);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AdminUsersComponent);
    http.match(`${AUTH_URL}/me`);
    const element = fixture.nativeElement as HTMLElement;
    const toasts = TestBed.inject(ToastService);
    const page = () => http.expectOne((request) => request.url === USERS_URL);
    const rows = () =>
      [...element.querySelectorAll<HTMLElement>('[data-user]')].map((row) => ({
        name: row.querySelector('[role="cell"] .truncate')?.textContent?.trim(),
        role: row.querySelector('[data-role]')?.textContent?.trim(),
        tester: row.querySelector('[data-tester]')!.getAttribute('aria-checked') === 'true',
        locked: row.querySelector<HTMLButtonElement>('[data-tester]')!.disabled,
        manage: row.querySelector('[data-manage-user]')?.getAttribute('href') ?? null,
      }));
    const toggle = (username: string) =>
      element.querySelector<HTMLButtonElement>(`[data-user="${username}"] [data-tester]`)!;
    const isTester = (username: string) => toggle(username).getAttribute('aria-checked');
    const settle = async () => {
      await fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve));
      await fixture.whenStable();
    };
    return { fixture, element, http, page, rows, toggle, isTester, settle, toasts };
  }

  async function respond(
    request: TestRequest,
    users: AdminUser[],
    total: number,
    settle: () => Promise<void>,
  ) {
    request.flush({ users, total });
    await settle();
  }

  it('lists the accounts, the own one first, and only manages those it may', async () => {
    const { element, page, rows, settle } = await setup();

    const first = page();
    expect(first.request.params.toString()).toBe('query=&offset=0&limit=20');
    await respond(first, [OAK, ELM, MISTY, BROCK], 4, settle);

    expect(rows()).toEqual([
      {
        name: 'oak (you)',
        role: 'ADMIN',
        tester: false,
        locked: true,
        manage: '/admin/resources?user=7',
      },
      { name: 'elm', role: 'ADMIN', tester: false, locked: true, manage: null },
      {
        name: 'misty',
        role: 'TESTER',
        tester: true,
        locked: false,
        manage: '/admin/resources?user=2',
      },
      {
        name: 'brock',
        role: 'USER',
        tester: false,
        locked: false,
        manage: '/admin/resources?user=3',
      },
    ]);
    expect(element.querySelector('[data-load-more]')).toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('searches once the trainer stops typing, and loads the next page', async () => {
    const { element, http, page, rows, settle } = await setup();
    await respond(page(), [OAK], 1, settle);
    vi.useFakeTimers();

    const search = element.querySelector<HTMLInputElement>('#admin-users-search')!;
    search.value = 'b';
    search.dispatchEvent(new Event('input'));
    search.value = ' bro ';
    search.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(SEARCH_DELAY_MS - 1);
    http.expectNone((request) => request.url === USERS_URL);
    vi.advanceTimersByTime(1);
    vi.useRealTimers();

    const found = page();
    expect(found.request.params.get('query')).toBe('bro');
    await respond(found, [BROCK], 21, settle);
    expect(rows().map(({ name }) => name)).toEqual(['brock']);

    element.querySelector<HTMLButtonElement>('[data-load-more]')!.click();
    const next = page();
    expect(next.request.params.toString()).toBe('query=bro&offset=1&limit=20');
    await respond(next, [MISTY], 21, settle);
    expect(rows().map(({ name }) => name)).toEqual(['brock', 'misty']);

    vi.useFakeTimers();
    search.value = 'zzz';
    search.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(SEARCH_DELAY_MS);
    vi.useRealTimers();
    await respond(page(), [], 0, settle);
    expect(element.querySelector('[data-no-users]')?.textContent?.trim()).toBe(
      'No trainer has that name.',
    );
  });

  it('says when the list could not be loaded, and tries again', async () => {
    const { element, page, rows, settle } = await setup();

    page().flush('', { status: 500, statusText: 'Error' });
    await settle();
    expect(element.querySelector('[data-users-error]')).not.toBeNull();
    const retry = element.querySelector<HTMLButtonElement>('[data-load-more]')!;
    expect(retry.textContent?.trim()).toBe('Retry');

    retry.click();
    const again = page();
    expect(again.request.params.get('offset')).toBe('0');
    await respond(again, [OAK], 1, settle);
    expect(rows()).toHaveLength(1);
    expect(element.querySelector('[data-users-error]')).toBeNull();
  });

  it('switches a user between USER and TESTER, and says how it went', async () => {
    const { http, page, rows, toggle, isTester, settle, toasts, fixture } = await setup();
    await respond(page(), [OAK, MISTY, BROCK], 3, settle);
    const success = vi.spyOn(toasts, 'success');
    const error = vi.spyOn(toasts, 'error');

    toggle('brock').click();
    await fixture.whenStable();
    expect(toggle('brock').disabled).toBe(true);
    const change = http.expectOne(`${USERS_URL}/3/role`);
    expect(change.request.body).toEqual({ role: 'TESTER' });
    change.flush(null, { status: 204, statusText: 'No Content' });
    await settle();
    expect(rows()[2]).toMatchObject({ role: 'TESTER', tester: true, locked: false });
    expect(success).toHaveBeenCalledWith('brock is now TESTER');

    toggle('misty').click();
    http
      .expectOne(`${USERS_URL}/2/role`)
      .flush(
        { error: 'the role of an admin cannot be changed', code: 'TARGET_IS_ADMIN' },
        { status: 409, statusText: 'Conflict' },
      );
    await settle();
    expect(isTester('misty')).toBe('true');
    expect(error).toHaveBeenLastCalledWith('misty is an admin: their role cannot be changed');

    toggle('misty').click();
    http.expectOne(`${USERS_URL}/2/role`).flush('', { status: 404, statusText: 'Not Found' });
    await settle();
    expect(error).toHaveBeenLastCalledWith('misty no longer exists');

    toggle('misty').click();
    http.expectOne(`${USERS_URL}/2/role`).flush('', { status: 500, statusText: 'Error' });
    await settle();
    expect(error).toHaveBeenLastCalledWith('The role of misty could not be changed');
  });

  it('puts the switch back quietly when the password is not typed', async () => {
    const { http, page, toggle, isTester, settle, toasts } = await setup();
    await respond(page(), [OAK, BROCK], 2, settle);
    const error = vi.spyOn(toasts, 'error');

    toggle('brock').click();
    http
      .expectOne(`${USERS_URL}/3/role`)
      .flush(
        { error: 'confirm your password first' },
        { status: 428, statusText: 'Precondition Required' },
      );
    await settle();
    expect(TestBed.inject(AdminStore).asking()).toBe(true);
    await TestBed.inject(AdminStore).cancel();
    await settle();

    expect(isTester('brock')).toBe('false');
    expect(error).not.toHaveBeenCalled();
  });
});
