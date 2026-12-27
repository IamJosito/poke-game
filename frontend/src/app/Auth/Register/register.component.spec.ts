import { accessNavigation } from '../../testing/access';
import { snapshotHtml } from '../../testing/html';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PendingRegistration } from '../../models/auth.model';
import { AUTH_URL } from '../../services/auth.service';
import { GuestProgressService } from '../../services/guest-progress.service';
import { copyOf } from '../../testing/captures';
import { SessionStorageService } from '../../services/session-storage.service';
import { AuthStore } from '../../store/auth.store';
import { ASH_SESSION } from '../../testing/session';
import { RegisterComponent } from './register.component';

const PENDING: PendingRegistration = {
  registrationToken: 'registration-token',
  resendAfterSeconds: 60,
  expiresInSeconds: 600,
};

describe('RegisterComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.useRealTimers();
  });

  async function setup() {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const navigate = accessNavigation();
    const fixture = TestBed.createComponent(RegisterComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const http = TestBed.inject(HttpTestingController);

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
    const errors = () =>
      [...element.querySelectorAll('[role="alert"] p')].map((e) => e.textContent?.trim());
    const rules = () =>
      [...element.querySelectorAll('[data-testid="password-rules"] [data-met]')].map(
        (rule) =>
          `${rule.getAttribute('data-met')} ${rule.textContent?.replace(/\s+/g, ' ').trim()}`,
      );
    const click = async (testId: string) => {
      element.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`)!.click();
      await fixture.whenStable();
    };
    /** Typing six digits in the first box fills them all, as pasting or autofill would */
    const typeCode = async (code: string) => {
      const box = element.querySelector<HTMLInputElement>('[data-testid="code-step"] input')!;
      box.value = code;
      box.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    /** Fills the form, sends it and answers that the code is on its way */
    const askForCode = async () => {
      fill(valid);
      await submit();
      http
        .expectOne(`${AUTH_URL}/register`)
        .flush(PENDING, { status: 202, statusText: 'Accepted' });
      await vi.waitFor(() =>
        expect(element.querySelector('[data-testid="code-step"]')).not.toBeNull(),
      );
      await fixture.whenStable();
    };
    const alert = () => element.querySelector('[role="alert"]')?.textContent?.trim();

    return {
      navigate,
      fixture,
      element,
      fill,
      submit,
      errors,
      rules,
      click,
      typeCode,
      askForCode,
      alert,
      http,
    };
  }

  const valid = {
    username: 'ash_ketchum',
    email: ' ash@example.com ',
    password: 'Pikachu-1234',
    'confirm-password': 'Pikachu-1234',
  };

  it('renders the sign up form', async () => {
    const { element } = await setup();

    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('ticks the requirements of the password while it is typed', async () => {
    const { fixture, fill, rules } = await setup();
    const steps: Record<string, string[]> = { empty: rules() };

    for (const password of ['pikachu', 'Pikachu', 'Pikachu-1234', 'ÑANDÚ-ñandú']) {
      fill({ password });
      await fixture.whenStable();
      steps[password] = rules();
    }

    expect(steps).toMatchSnapshot();
  });

  it('checks every field before sending anything', async () => {
    const { fill, submit, errors, http } = await setup();

    fill({
      username: 'a!',
      email: 'not-an-email',
      password: 'lowercase-only',
      'confirm-password': 'different',
    });
    await submit();
    expect(errors()).toMatchSnapshot('invalid');

    // 19 emoji are 38 characters but 76 bytes, over the 72 bcrypt reads
    const emoji = 'Aa' + '😀'.repeat(19);
    fill({ password: emoji, 'confirm-password': emoji });
    await submit();
    expect(errors()).toMatchSnapshot('too long password');

    http.expectNone(`${AUTH_URL}/register`);
  });

  it('asks for the code emailed, with a countdown to ask for another', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(new Date('2026-12-07T10:00:00Z'));
    const { fixture, element, fill, submit, http } = await setup();

    fill(valid);
    await submit();
    const request = http.expectOne(`${AUTH_URL}/register`);
    expect(request.request.body).toEqual({
      username: 'ash_ketchum',
      email: 'ash@example.com',
      password: 'Pikachu-1234',
      language: 'en',
    });
    request.flush(PENDING, { status: 202, statusText: 'Accepted' });
    // Not `vi.waitFor`, which would move the fake clock
    await fixture.whenStable();
    await fixture.whenStable();

    expect(element.querySelector('[data-testid="code-step"]')).not.toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot('code step');
    const resend = () => element.querySelector<HTMLElement>('[data-testid="resend-code"]')!;
    expect(resend().tagName).toBe('SPAN');

    vi.advanceTimersByTime(59_000);
    await fixture.whenStable();
    expect(resend().textContent?.trim()).toBe('Send another code in 1 s');

    vi.advanceTimersByTime(1_000);
    await fixture.whenStable();
    expect(resend().tagName).toBe('BUTTON');
    expect(resend().textContent?.trim()).toBe('Send another code');
  });

  it('creates the account and logs the user in with the right code', async () => {
    const { fixture, typeCode, askForCode, http, errors, element, navigate } = await setup();
    await askForCode();

    // An incomplete code is not sent
    await typeCode('123');
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(errors()).toEqual(['Type the 6 digits of the code']);
    http.expectNone(`${AUTH_URL}/register/verify`);

    await typeCode('123456');
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne(`${AUTH_URL}/register/verify`);
    expect(request.request.body).toEqual({
      registrationToken: 'registration-token',
      code: '123456',
    });
    request.flush(ASH_SESSION, { status: 201, statusText: 'Created' });

    await vi.waitFor(() => expect(TestBed.inject(SessionStorageService).token()).toBe('ash-token'));
    expect(navigate).toHaveBeenLastCalledWith('/');
  });

  it('explains a wrong code and sends another one', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    const { fixture, element, typeCode, askForCode, click, alert, http } = await setup();
    await askForCode();

    await typeCode('000000');
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    http
      .expectOne(`${AUTH_URL}/register/verify`)
      .flush({ error: 'code is not valid' }, { status: 400, statusText: 'Bad Request' });
    await vi.waitFor(() => expect(alert()).toBe('The code is not correct'));

    // `vi.waitFor` moved the fake clock a little, so the minute ends a bit later
    vi.advanceTimersByTime(61_000);
    await fixture.whenStable();
    await click('resend-code');
    const resend = http.expectOne(`${AUTH_URL}/register/resend`);
    expect(resend.request.body).toEqual({
      registrationToken: 'registration-token',
      email: 'ash@example.com',
      language: 'en',
    });
    resend.flush(PENDING, { status: 202, statusText: 'Accepted' });
    await vi.waitFor(() =>
      expect(alert()).toBe('We have sent you a new code. The previous one no longer works.'),
    );
    await fixture.whenStable();

    expect(element.querySelector<HTMLInputElement>('[data-testid="code-step"] input')!.value).toBe(
      '',
    );
  });

  it('goes back to the details, still filled in', async () => {
    const { element, askForCode, click } = await setup();
    await askForCode();

    await click('code-back');

    expect(element.querySelector('[data-testid="code-step"]')).toBeNull();
    expect(element.querySelector<HTMLInputElement>('#register-username')!.value).toBe(
      'ash_ketchum',
    );
  });

  it('switches to the login form', async () => {
    const { click, navigate } = await setup();

    await click('go-login');

    expect(navigate).toHaveBeenLastCalledWith('/login');
  });

  it('explains when the username is taken', async () => {
    const { fixture, fill, submit, alert, http } = await setup();

    fill(valid);
    await submit();
    http
      .expectOne(`${AUTH_URL}/register`)
      .flush({ error: 'username already in use' }, { status: 409, statusText: 'No' });
    await vi.waitFor(() => expect(alert()).not.toBe(''));
    await fixture.whenStable();

    expect(alert()).toMatchSnapshot();
  });

  it('warns a visitor who has caught something that it will be lost', async () => {
    const { fixture, element } = await setup();
    const notice = () => element.querySelector('[data-testid="guest-loss"]');
    expect(notice()).toBeNull();

    TestBed.inject(GuestProgressService).setCopies([copyOf({ id: 1 }), copyOf({ id: 2 })]);
    await fixture.whenStable();

    expect(notice()!.textContent).toContain('Creating the account deletes');
    expect(notice()!.textContent).toContain('(2 Pokémon)');
  });
});
