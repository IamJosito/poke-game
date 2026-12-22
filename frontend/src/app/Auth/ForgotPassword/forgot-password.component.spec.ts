import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PendingOperation } from '../../models/auth.model';
import { PASSWORD_URL } from '../../services/account.service';
import { accessNavigation } from '../../testing/access';
import { snapshotHtml } from '../../testing/html';
import { ForgotPasswordComponent } from './forgot-password.component';

const PENDING: PendingOperation = {
  operationToken: 'reset-token',
  resendAfterSeconds: 60,
  expiresInSeconds: 600,
};

describe('ForgotPasswordComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.useRealTimers();
  });

  async function setup() {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const navigate = accessNavigation();
    const fixture = TestBed.createComponent(ForgotPasswordComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const http = TestBed.inject(HttpTestingController);

    const fill = (id: string, value: string) => {
      const input = element.querySelector<HTMLInputElement>(`#${id}`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    const submit = async () => {
      element.querySelector('form')!.dispatchEvent(new Event('submit'));
      await fixture.whenStable();
    };
    const click = async (testId: string) => {
      // A PrimeNG button listens on the button inside it
      const target = element.querySelector<HTMLElement>(`[data-testid="${testId}"]`)!;
      (target.querySelector('button') ?? target).click();
      await fixture.whenStable();
    };
    const typeCode = async (code: string) => {
      const box = element.querySelector<HTMLInputElement>('[data-testid="code-step"] input')!;
      box.value = code;
      box.dispatchEvent(new Event('input'));
      await fixture.whenStable();
      await submit();
    };
    const shows = (testId: string) => element.querySelector(`[data-testid="${testId}"]`) !== null;
    const settle = async () => {
      await fixture.whenStable();
      await fixture.whenStable();
    };
    const alert = () => element.querySelector('[role="alert"]')?.textContent?.trim();
    const errors = () =>
      [...element.querySelectorAll('[role="alert"] p')].map((e) => e.textContent?.trim());

    /** Sends the email and answers that the code is on its way */
    const askForCode = async () => {
      fill('forgot-email', ' ash@example.com ');
      await submit();
      const request = http.expectOne(`${PASSWORD_URL}/forgot`);
      request.flush(PENDING, { status: 202, statusText: 'Accepted' });
      await settle();
      return request.request.body;
    };

    /** Types the right code */
    const verifyCode = async () => {
      await typeCode('123456');
      const request = http.expectOne(`${PASSWORD_URL}/verify`);
      request.flush(null, { status: 204, statusText: 'No Content' });
      await settle();
      return request.request.body;
    };

    return {
      navigate,
      fixture,
      element,
      http,
      fill,
      submit,
      click,
      typeCode,
      shows,
      settle,
      alert,
      errors,
      askForCode,
      verifyCode,
    };
  }

  it('asks for the email of the account', async () => {
    const { element, submit, fill, errors, http } = await setup();

    expect(snapshotHtml(element)).toMatchSnapshot();

    await submit();
    expect(errors()).toEqual(['Enter a valid email']);
    fill('forgot-email', 'not-an-email');
    await submit();
    expect(errors()).toEqual(['Enter a valid email']);
    http.expectNone(`${PASSWORD_URL}/forgot`);
  });

  it('recovers the password with the emailed code', async () => {
    const {
      element,
      shows,
      askForCode,
      verifyCode,
      fill,
      submit,
      errors,
      http,
      settle,
      click,
      navigate,
    } = await setup();

    expect(await askForCode()).toEqual({ email: 'ash@example.com', language: 'en' });
    expect(element.querySelector('[data-testid="code-email"]')?.textContent).toBe(
      'ash@example.com',
    );
    expect(shows('spam-notice')).toBe(true);

    expect(await verifyCode()).toEqual({ operationToken: 'reset-token', code: '123456' });
    expect(shows('forgot-password')).toBe(true);
    expect(snapshotHtml(element)).toMatchSnapshot('new password');

    fill('forgot-new-password', 'pikachu');
    fill('forgot-confirm-password', 'pikachu!');
    await submit();
    // One message at a time, in the place kept for it
    expect(errors()).toEqual(['The password does not meet every requirement']);
    fill('forgot-new-password', 'Pikachu-1234');
    await submit();
    expect(errors()).toEqual(['The passwords do not match']);
    http.expectNone(`${PASSWORD_URL}/reset`);

    fill('forgot-new-password', 'Bulbasaur-5678');
    fill('forgot-confirm-password', 'Bulbasaur-5678');
    await submit();
    const reset = http.expectOne(`${PASSWORD_URL}/reset`);
    expect(reset.request.body).toEqual({
      operationToken: 'reset-token',
      password: 'Bulbasaur-5678',
    });
    reset.flush(null, { status: 204, statusText: 'No Content' });
    await settle();

    expect(shows('forgot-done')).toBe(true);
    expect(snapshotHtml(element)).toMatchSnapshot('done');
    await click('go-login');
    expect(navigate).toHaveBeenLastCalledWith('/login');
  });

  it('explains a wrong or expired code and sends another one', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    const { fixture, typeCode, askForCode, click, alert, http, settle, element } = await setup();
    await askForCode();

    await typeCode('000000');
    http
      .expectOne(`${PASSWORD_URL}/verify`)
      .flush({ error: 'code is not valid' }, { status: 400, statusText: 'Bad Request' });
    await settle();
    expect(alert()).toBe('The code is not correct');

    await typeCode('000000');
    http
      .expectOne(`${PASSWORD_URL}/verify`)
      .flush({ error: 'code has expired' }, { status: 410, statusText: 'Gone' });
    await settle();
    expect(alert()).toBe('The code has expired. Ask for another one or start again');

    vi.advanceTimersByTime(60_000);
    await fixture.whenStable();
    await click('resend-code');
    const resend = http.expectOne(`${PASSWORD_URL}/resend`);
    expect(resend.request.body).toEqual({
      operationToken: 'reset-token',
      email: 'ash@example.com',
      language: 'en',
    });
    resend.flush(PENDING, { status: 202, statusText: 'Accepted' });
    await settle();

    expect(alert()).toBe('We have sent you a new code. The previous one no longer works.');
  });

  it('follows the wait the API asks for after too many codes', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    const { fixture, askForCode, click, alert, http, settle, element } = await setup();
    await askForCode();
    vi.advanceTimersByTime(60_000);
    await fixture.whenStable();

    await click('resend-code');
    http
      .expectOne(`${PASSWORD_URL}/resend`)
      .flush(
        { error: 'too many codes asked for, try again later', retryAfterSeconds: 3300 },
        { status: 429, statusText: 'Too Many Requests' },
      );
    await settle();

    expect(alert()).toBe('Too many codes asked for. Try again later');
    expect(element.querySelector('[data-testid="resend-code"]')?.textContent?.trim()).toBe(
      'Send another code in 3300 s',
    );
  });

  it('goes back to the email, and to the login', async () => {
    const { element, askForCode, click, shows, navigate } = await setup();
    await askForCode();

    await click('code-back');
    expect(shows('forgot-email')).toBe(true);
    expect(element.querySelector<HTMLInputElement>('#forgot-email')!.value).toBe('ash@example.com');

    // Back to the email, whose link leads to the login
    await click('go-login');
    expect(navigate).toHaveBeenLastCalledWith('/login');
  });

  it('starts again when the time to choose the password ran out', async () => {
    const { askForCode, verifyCode, fill, submit, http, alert, settle, click, shows } =
      await setup();
    await askForCode();
    await verifyCode();

    fill('forgot-new-password', 'Bulbasaur-5678');
    fill('forgot-confirm-password', 'Bulbasaur-5678');
    await submit();
    http
      .expectOne(`${PASSWORD_URL}/reset`)
      .flush({ error: 'code has expired' }, { status: 410, statusText: 'Gone' });
    await settle();
    expect(alert()).toBe('The code has expired. Ask for another one or start again');

    await click('restart');
    expect(shows('forgot-email')).toBe(true);
    expect(alert()).toBe('');
  });

  it('explains an email that cannot be asked for', async () => {
    const { fill, submit, http, alert, settle, shows } = await setup();

    fill('forgot-email', 'ash@example.com');
    await submit();
    http
      .expectOne(`${PASSWORD_URL}/forgot`)
      .flush(
        { error: 'wait before asking for another code', retryAfterSeconds: 30 },
        { status: 429, statusText: 'Too Many Requests' },
      );
    await settle();

    expect(alert()).toBe('Wait a moment before asking for another code');
    expect(shows('forgot-email')).toBe(true);
  });
});
