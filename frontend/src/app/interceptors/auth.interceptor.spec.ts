import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessionStorageService } from '../services/session-storage.service';
import { ASH_SESSION, storeSession } from '../testing/session';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor', () => {
  afterEach(() => localStorage.clear());

  function setup() {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    return {
      http: TestBed.inject(HttpClient),
      controller: TestBed.inject(HttpTestingController),
      session: TestBed.inject(SessionStorageService),
      router,
    };
  }

  it('sends the token only to our API', () => {
    storeSession();
    const { http, controller } = setup();

    http.get('/api/captures').subscribe();
    http.get('https://pokeapi.co/api/v2/pokemon').subscribe();
    http.get('/api/auth/me', { headers: { Authorization: 'Bearer explicit' } }).subscribe();

    const header = (url: string) => controller.expectOne(url).request.headers.get('Authorization');
    expect({
      api: header('/api/captures'),
      pokeApi: header('https://pokeapi.co/api/v2/pokemon'),
      explicit: header('/api/auth/me'),
    }).toMatchSnapshot();
  });

  it('sends nothing without a session', () => {
    const { http, controller } = setup();

    http.get('/api/captures').subscribe();

    expect(controller.expectOne('/api/captures').request.headers.has('Authorization')).toBe(false);
  });

  it('drops a rejected session and goes to the login page', async () => {
    storeSession();
    const { http, controller, session, router } = setup();

    const request = firstValueFrom(http.get('/api/captures'));
    controller.expectOne('/api/captures').flush('', { status: 401, statusText: 'Unauthorized' });

    await expect(request).rejects.toMatchObject({ status: 401 });
    expect(session.token()).toBeNull();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/login');
  });

  it('keeps the session on other errors or when it already changed', async () => {
    storeSession();
    const { http, controller, session, router } = setup();

    const failed = firstValueFrom(http.get('/api/captures'));
    controller.expectOne('/api/captures').flush('', { status: 500, statusText: 'Error' });
    await expect(failed).rejects.toMatchObject({ status: 500 });

    const stale = firstValueFrom(http.get('/api/captures'));
    session.save({ ...ASH_SESSION, token: 'new-token' });
    controller.expectOne('/api/captures').flush('', { status: 401, statusText: 'Unauthorized' });
    await expect(stale).rejects.toMatchObject({ status: 401 });

    expect(session.token()).toBe('new-token');
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });
});
