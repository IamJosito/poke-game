import { snapshotHtml } from '../../testing/html';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AUTH_URL } from '../../services/auth.service';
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

  it('asks for the missing fields instead of sending the form', async () => {
    const { element, submit, http } = await setup();

    await submit();

    expect([...element.querySelectorAll('small')].map((e) => e.textContent?.trim())).toEqual([
      'Enter your username',
      'Enter your password',
    ]);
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
    const { fixture, type, submit, http } = await setup();

    type('#login-username', 'ash');
    type('#login-password', 'pikachu-1234');
    await submit();
    http.expectOne(`${AUTH_URL}/login`).flush(ASH_SESSION);
    await fixture.whenStable();

    await vi.waitFor(() => expect(TestBed.inject(SessionStorageService).token()).toBe('ash-token'));
    expect(TestBed.inject(AuthStore).dialog()).toBeNull();
  });

  it('switches to the sign up form', async () => {
    const { fixture, element } = await setup();

    element.querySelector<HTMLButtonElement>('[data-testid="go-register"]')!.click();
    await fixture.whenStable();

    expect(TestBed.inject(AuthStore).dialog()).toBe('register');
  });

  it('opens the recovery of a forgotten password', async () => {
    const { fixture, element } = await setup();

    element.querySelector<HTMLButtonElement>('[data-testid="go-forgot"]')!.click();
    await fixture.whenStable();

    expect(TestBed.inject(AuthStore).dialog()).toBe('forgot');
  });
});
