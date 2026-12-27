import { accessNavigation } from '../../testing/access';
import { snapshotHtml } from '../../testing/html';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AUTH_URL } from '../../services/auth.service';
import { GuestProgressService } from '../../services/guest-progress.service';
import { copyOf } from '../../testing/captures';
import { SessionStorageService } from '../../services/session-storage.service';
import { AuthStore } from '../../store/auth.store';
import { ASH_SESSION } from '../../testing/session';
import { LoginComponent } from './login.component';

describe('LoginComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup() {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const navigate = accessNavigation();
    const fixture = TestBed.createComponent(LoginComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    const type = (selector: string, value: string) => {
      const input = element.querySelector<HTMLInputElement>(selector)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    const submit = async () => {
      element.querySelector('form')!.dispatchEvent(new Event('submit'));
      await fixture.whenStable();
    };

    return {
      navigate,
      fixture,
      element,
      type,
      submit,
      http: TestBed.inject(HttpTestingController),
    };
  }

  it('renders the login form', async () => {
    const { element } = await setup();

    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('goes back to the game without an account', async () => {
    const { element, navigate } = await setup();

    element.querySelector<HTMLButtonElement>('[data-testid="continue-guest"]')!.click();

    expect(navigate).toHaveBeenLastCalledWith('/');
  });

  it('asks for the missing fields instead of sending the form', async () => {
    const { element, submit, http } = await setup();

    await submit();

    expect(element.querySelector('[role="alert"]')?.textContent?.trim()).toBe(
      'Enter your username',
    );
    http.expectNone(`${AUTH_URL}/login`);
  });

  it('sends the credentials and shows the API error', async () => {
    const { fixture, element, type, submit, http } = await setup();

    type('#login-username', 'ash');
    type('#login-password', 'wrong-password');
    await submit();

    const request = http.expectOne(`${AUTH_URL}/login`);
    expect(request.request.body).toEqual({ username: 'ash', password: 'wrong-password' });
    request.flush({ error: 'invalid username or password' }, { status: 401, statusText: 'No' });
    await vi.waitFor(() =>
      expect(element.querySelector('[role="alert"]')?.textContent).toContain(
        'Invalid username or password',
      ),
    );
    await fixture.whenStable();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('logs the user in', async () => {
    const { fixture, type, submit, http, navigate } = await setup();

    type('#login-username', 'ash');
    type('#login-password', 'pikachu-1234');
    await submit();
    http.expectOne(`${AUTH_URL}/login`).flush(ASH_SESSION);
    await fixture.whenStable();

    await vi.waitFor(() => expect(TestBed.inject(SessionStorageService).token()).toBe('ash-token'));
    expect(navigate).toHaveBeenLastCalledWith('/');
  });

  it('switches to the sign up form', async () => {
    const { fixture, element, navigate } = await setup();

    element.querySelector<HTMLButtonElement>('[data-testid="go-register"]')!.click();
    await fixture.whenStable();

    expect(navigate).toHaveBeenLastCalledWith('/register');
  });

  it('opens the recovery of a forgotten password', async () => {
    const { fixture, element, navigate } = await setup();

    element.querySelector<HTMLButtonElement>('[data-testid="go-forgot"]')!.click();
    await fixture.whenStable();

    expect(navigate).toHaveBeenLastCalledWith('/login/forgot');
  });

  it('warns a visitor who has caught something that it will be lost', async () => {
    const { fixture, element } = await setup();
    const notice = () => element.querySelector('[data-testid="guest-loss"]');
    expect(notice()).toBeNull();

    TestBed.inject(GuestProgressService).setCopies([copyOf({ id: 1 }), copyOf({ id: 2 })]);
    await fixture.whenStable();

    expect(notice()!.textContent).toContain('Logging in deletes');
    expect(notice()!.textContent).toContain('(2 Pokémon)');
  });
});
