import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { ADMIN_URL } from '../services/admin.service';
import { AUTH_URL } from '../services/auth.service';
import { SessionStorageService } from '../services/session-storage.service';
import { snapshotHtml } from '../testing/html';
import { OAK_ADMIN_SESSION, storeSession } from '../testing/session';
import { AdminComponent } from './admin.component';
import { adminHome } from './admin.guard';
import { ADMIN_ROUTES } from './admin.routes';
import { AdminHistoryComponent } from './History/admin-history';
import { AdminPricesComponent } from './Prices/admin-prices';
import { AdminSetsComponent } from './Sets/admin-sets';
import { TesterSetsComponent } from './Sets/tester-sets';
import { GivePokemonComponent } from './GivePokemon/give-pokemon';
import { AdminResourcesComponent } from './Resources/admin-resources';
import { AdminUsersComponent } from './Users/admin-users';

describe('AdminComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  async function setup(session = OAK_ADMIN_SESSION) {
    storeSession(session);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(AdminComponent);
    const http = TestBed.inject(HttpTestingController);
    http.match(`${AUTH_URL}/me`);
    await fixture.whenStable();
    return { fixture, http, navigate, element: fixture.nativeElement as HTMLElement };
  }

  it('asks for the password on entering when this session has not confirmed it', async () => {
    const { fixture, http, element } = await setup();
    expect(element.querySelector('app-confirm-password')).toBeNull();

    http.expectOne(`${ADMIN_URL}/confirm`).flush({ expiresAt: null });
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();

    expect(element.querySelector('h1')?.textContent).toContain('Admin panel');
    expect(element.querySelector('app-confirm-password')).not.toBeNull();
    expect(
      [...element.querySelectorAll('[data-admin-sections] a')].map((link) =>
        link.getAttribute('href'),
      ),
    ).toHaveLength(6);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('asks a tester for no password', async () => {
    const { http, element, navigate } = await setup({
      ...OAK_ADMIN_SESSION,
      user: { ...OAK_ADMIN_SESSION.user, role: 'TESTER' },
    });

    http.expectNone(`${ADMIN_URL}/confirm`);
    expect(element.querySelector('app-confirm-password')).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('leaves the panel when the account is no longer an admin', async () => {
    const { fixture, navigate } = await setup();

    TestBed.inject(SessionStorageService).clear();
    await fixture.whenStable();

    expect(navigate).toHaveBeenCalledWith('/');
  });

  it('opens the users first, and has a screen for each section', async () => {
    const [shell] = ADMIN_ROUTES;
    expect(shell.component).toBe(AdminComponent);
    const children = shell.children!;
    expect(children[0].redirectTo).toBe(adminHome);
    const screens = await Promise.all(
      children.slice(1).map(async (route) => route.loadComponent!()),
    );
    expect(screens).toEqual([
      AdminUsersComponent,
      AdminResourcesComponent,
      GivePokemonComponent,
      AdminSetsComponent,
      TesterSetsComponent,
      AdminPricesComponent,
      AdminHistoryComponent,
    ]);
  });
});
