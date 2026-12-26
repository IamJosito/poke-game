import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PendingOperation } from '../../models/auth.model';
import { EMAIL_URL } from '../../services/account.service';
import { snapshotHtml } from '../../testing/html';
import { storeSession } from '../../testing/session';
import { ChangeEmailComponent } from './change-email.component';

const PENDING: PendingOperation = {
  operationToken: 'change-token',
  resendAfterSeconds: 60,
  expiresInSeconds: 600,
};

describe('ChangeEmailComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.useRealTimers();
  });

  async function setup() {
    storeSession();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(ChangeEmailComponent);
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
    const settle = async () => {
      await fixture.whenStable();
      await fixture.whenStable();
    };
    const click = async (testId: string) => {
      // A PrimeNG button listens on the button inside it
      const target = element.querySelector<HTMLElement>(`[data-testid="${testId}"]`)!;
      (target.querySelector('button') ?? target).click();
      await settle();
    };
    const typeCode = async (code: string) => {
      const box = element.querySelector<HTMLInputElement>('[data-testid="code-step"] input')!;
      box.value = code;
      box.dispatchEvent(new Event('input'));
      await fixture.whenStable();
      await submit();
    };
    const answer = async (url: string, body: object | null, status = 202) => {
      const request = http.expectOne(url);
      request.flush(body, { status, statusText: String(status) });
      await settle();
      return request.request.body;
    };
    const shows = (testId: string) => element.querySelector(`[data-testid="${testId}"]`) !== null;
    const alert = () => element.querySelector('[role="alert"]')?.textContent?.trim();

    /** The password and the current email, which get the first code */
    const start = async () => {
      fill('email-password', 'Pikachu-1234');
      fill('email-current', ' ash@example.com ');
      await submit();
    };
    /** Up to the step of the new email */
    const proveCurrentEmail = async () => {
      await start();
      await answer(`${EMAIL_URL}/change`, PENDING);
      await typeCode('123456');
      await answer(`${EMAIL_URL}/verify-current`, null, 204);
    };

    return {
      element,
      http,
      fill,
      submit,
      click,
      typeCode,
      answer,
      shows,
      alert,
      start,
      proveCurrentEmail,
      fixture,
    };
  }

  it('asks for the password and the current email first', async () => {
    const { element, submit, http } = await setup();
    expect(snapshotHtml(element)).toMatchSnapshot();

    await submit();
    // One error at a time, in the place kept for it
    expect(element.querySelector('[role="alert"]')?.textContent?.trim()).toBe(
      'Enter your password',
    );
    http.expectNone(`${EMAIL_URL}/change`);
  });

  it('changes the email in three steps', async () => {
    const { element, start, answer, typeCode, fill, submit, shows } = await setup();

    await start();
    expect(await answer(`${EMAIL_URL}/change`, PENDING)).toEqual({
      password: 'Pikachu-1234',
      email: 'ash@example.com',
      language: 'en',
    });
    expect(element.querySelector('[data-testid="code-email"]')?.textContent).toBe(
      'ash@example.com',
    );
    expect(shows('spam-notice')).toBe(true);

    await typeCode('123456');
    expect(await answer(`${EMAIL_URL}/verify-current`, null, 204)).toEqual({
      operationToken: 'change-token',
      code: '123456',
    });
    expect(snapshotHtml(element)).toMatchSnapshot('new email');

    fill('email-new', 'ash.new@example.com');
    await submit();
    expect(await answer(`${EMAIL_URL}/new`, PENDING)).toEqual({
      operationToken: 'change-token',
      email: 'ash.new@example.com',
      language: 'en',
    });
    expect(element.querySelector('[data-testid="code-email"]')?.textContent).toBe(
      'ash.new@example.com',
    );

    await typeCode('654321');
    expect(await answer(`${EMAIL_URL}/verify-new`, null, 204)).toEqual({
      operationToken: 'change-token',
      code: '654321',
    });
    expect(shows('email-done')).toBe(true);
    expect(snapshotHtml(element)).toMatchSnapshot('done');
  });

  it('explains a wrong password or a wrong current email', async () => {
    const { start, answer, alert, shows } = await setup();

    await start();
    await answer(`${EMAIL_URL}/change`, { error: 'current password is not valid' }, 403);
    expect(alert()).toBe('The current password is not correct');

    await start();
    await answer(`${EMAIL_URL}/change`, { error: 'email does not match the account' }, 403);
    expect(alert()).toBe('That is not the email of your account');
    expect(shows('email-start')).toBe(true);
  });

  it('goes back to fix the new email, resends its code and starts again', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    const { proveCurrentEmail, fill, submit, answer, click, shows, alert, element, fixture } =
      await setup();
    await proveCurrentEmail();

    fill('email-new', 'ash@example.com');
    await submit();
    await answer(`${EMAIL_URL}/new`, { error: 'new email is the current one' }, 400);
    expect(alert()).toBe('That is already your email');

    fill('email-new', 'ash.typo@example.com');
    await submit();
    await answer(`${EMAIL_URL}/new`, PENDING);
    await click('code-back');
    expect(shows('email-new')).toBe(true);
    expect(element.querySelector<HTMLInputElement>('#email-new')!.value).toBe(
      'ash.typo@example.com',
    );

    fill('email-new', 'ash.new@example.com');
    await submit();
    await answer(`${EMAIL_URL}/new`, PENDING);
    vi.advanceTimersByTime(60_000);
    await fixture.whenStable();
    await click('resend-code');
    expect(await answer(`${EMAIL_URL}/resend`, PENDING)).toEqual({
      operationToken: 'change-token',
      email: 'ash.new@example.com',
      language: 'en',
    });
    expect(element.querySelector('[data-testid="code-feedback"]')?.textContent?.trim()).toBe(
      'We have sent you a new code. The previous one no longer works.',
    );

    await click('code-back');
    await click('restart');
    expect(shows('email-start')).toBe(true);
  });

  it('explains an email taken before it was saved, and a skipped step', async () => {
    const { proveCurrentEmail, fill, submit, answer, typeCode, alert, click, shows } =
      await setup();
    await proveCurrentEmail();
    fill('email-new', 'gary@example.com');
    await submit();
    await answer(`${EMAIL_URL}/new`, PENDING);

    await typeCode('654321');
    await answer(`${EMAIL_URL}/verify-new`, { error: 'email already in use' }, 409);
    expect(alert()).toBe('That email is already in use');

    await typeCode('654321');
    await answer(`${EMAIL_URL}/verify-new`, { error: 'complete the previous step first' }, 409);
    expect(alert()).toBe('That step is not available yet. Start again');
    await click('code-back');
    expect(shows('email-new')).toBe(true);
  });

  it('starts again from the first code and once done', async () => {
    const { start, answer, click, shows, proveCurrentEmail, fill, submit, typeCode } =
      await setup();
    await start();
    await answer(`${EMAIL_URL}/change`, PENDING);
    await click('code-back');
    expect(shows('email-start')).toBe(true);

    await proveCurrentEmail();
    fill('email-new', 'ash.new@example.com');
    await submit();
    await answer(`${EMAIL_URL}/new`, PENDING);
    await typeCode('654321');
    await answer(`${EMAIL_URL}/verify-new`, null, 204);
    await click('restart');
    expect(shows('email-start')).toBe(true);
  });
});
