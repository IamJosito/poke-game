import { snapshotHtml } from '../../testing/html';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AUTH_URL } from '../../services/auth.service';
import { SessionStorageService } from '../../services/session-storage.service';
import { AuthStore } from '../../store/auth.store';
import { ASH_SESSION } from '../../testing/session';
import { RegisterComponent } from './register.component';

describe('RegisterComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup() {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(RegisterComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    const fill = (values: Partial<Record<string, string>>) => {
      for (const [id, value] of Object.entries(values)) {
        const input = element.querySelector<HTMLInputElement>(`#register-${id}`)!;
        input.value = value!;
        input.dispatchEvent(new Event('input'));
      }
    };
    const submit = async () => {
      element.querySelector('form')!.dispatchEvent(new Event('submit'));
      await fixture.whenStable();
    };
    const errors = () => [...element.querySelectorAll('small')].map((e) => e.textContent?.trim());

    return { fixture, element, fill, submit, errors, http: TestBed.inject(HttpTestingController) };
  }

  const valid = {
    username: 'ash_ketchum',
    email: ' ash@example.com ',
    password: 'pikachu-1234',
    'confirm-password': 'pikachu-1234',
  };

  it('renders the sign up form', async () => {
    const { element } = await setup();

    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('checks every field before sending anything', async () => {
    const { fill, submit, errors, http } = await setup();

    fill({
      username: 'a!',
      email: 'not-an-email',
      password: 'short',
      'confirm-password': 'different',
    });
    await submit();
    expect(errors()).toMatchSnapshot('invalid');

    // 19 emoji are 38 characters but 76 bytes, over the 72 bcrypt reads
    fill({ password: '😀'.repeat(19), 'confirm-password': '😀'.repeat(19) });
    await submit();
    expect(errors()).toMatchSnapshot('too long password');

    http.expectNone(`${AUTH_URL}/register`);
  });

  it('creates the account and logs the user in', async () => {
    const { fixture, fill, submit, http } = await setup();

    fill(valid);
    await submit();
    const request = http.expectOne(`${AUTH_URL}/register`);
    expect(request.request.body).toEqual({
      username: 'ash_ketchum',
      email: 'ash@example.com',
      password: 'pikachu-1234',
    });
    request.flush(ASH_SESSION, { status: 201, statusText: 'Created' });
    await fixture.whenStable();

    await vi.waitFor(() => expect(TestBed.inject(SessionStorageService).token()).toBe('ash-token'));
    expect(TestBed.inject(AuthStore).dialog()).toBeNull();
  });

  it('switches to the login form', async () => {
    const { fixture, element } = await setup();

    element.querySelector<HTMLButtonElement>('[data-testid="go-login"]')!.click();
    await fixture.whenStable();

    expect(TestBed.inject(AuthStore).dialog()).toBe('login');
  });

  it('explains when the username or email is taken', async () => {
    const { fixture, element, fill, submit, http } = await setup();

    fill(valid);
    await submit();
    http
      .expectOne(`${AUTH_URL}/register`)
      .flush({ error: 'username or email already in use' }, { status: 409, statusText: 'No' });
    await vi.waitFor(() => expect(element.querySelector('[role="alert"]')).not.toBeNull());
    await fixture.whenStable();

    expect(element.querySelector('[role="alert"]')?.textContent?.trim()).toMatchSnapshot();
  });
});
