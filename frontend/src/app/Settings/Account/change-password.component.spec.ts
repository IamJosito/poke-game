import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PASSWORD_URL } from '../../services/account.service';
import { snapshotHtml } from '../../testing/html';
import { storeSession } from '../../testing/session';
import { ChangePasswordComponent } from './change-password.component';

describe('ChangePasswordComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup() {
    storeSession();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(ChangePasswordComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const fill = (values: Record<string, string>) => {
      for (const [id, value] of Object.entries(values)) {
        const input = element.querySelector<HTMLInputElement>(`#change-${id}`)!;
        input.value = value;
        input.dispatchEvent(new Event('input'));
      }
    };
    const submit = async () => {
      element.querySelector('form')!.dispatchEvent(new Event('submit'));
      await fixture.whenStable();
    };
    const settle = async () => {
      await fixture.whenStable();
      await fixture.whenStable();
    };
    return {
      element,
      fill,
      submit,
      settle,
      http: TestBed.inject(HttpTestingController),
      alert: () => element.querySelector('[role="alert"]')?.textContent?.trim(),
      status: () => element.querySelector('[role="status"]')?.textContent?.trim(),
    };
  }

  const valid = {
    'current-password': 'Pikachu-1234',
    'new-password': 'Bulbasaur-5678',
    'confirm-password': 'Bulbasaur-5678',
  };

  it('asks for the current password and a new one that meets the rules', async () => {
    const { element, fill, submit, alert, http } = await setup();
    expect(snapshotHtml(element)).toMatchSnapshot();

    await submit();
    // One error at a time, in the place kept for it
    expect(alert()).toBe('Enter your password');
    fill({ 'current-password': 'Pikachu-1234' });
    await submit();
    expect(alert()).toBe('The password does not meet every requirement');
    fill({ ...valid, 'confirm-password': 'Bulbasaur-0000' });
    await submit();
    expect(alert()).toBe('The passwords do not match');
    http.expectNone(`${PASSWORD_URL}/change`);
  });

  it('changes the password and says that the other devices logged out', async () => {
    const { element, fill, submit, settle, http, status } = await setup();

    fill(valid);
    await submit();
    const request = http.expectOne(`${PASSWORD_URL}/change`);
    expect(request.request.body).toEqual({
      currentPassword: 'Pikachu-1234',
      newPassword: 'Bulbasaur-5678',
    });
    request.flush(null, { status: 204, statusText: 'No Content' });
    await settle();

    expect(status()).toBe('Your password has changed. Your other devices have been logged out.');
    expect(element.querySelector<HTMLInputElement>('#change-current-password')!.value).toBe('');
  });

  it('explains a wrong current password and the limit of tries', async () => {
    const { fill, submit, settle, http, alert, status } = await setup();

    fill(valid);
    await submit();
    http
      .expectOne(`${PASSWORD_URL}/change`)
      .flush({ error: 'current password is not valid' }, { status: 403, statusText: 'Forbidden' });
    await settle();
    expect(alert()).toBe('The current password is not correct');

    await submit();
    http
      .expectOne(`${PASSWORD_URL}/change`)
      .flush(
        { error: 'too many wrong passwords, try again later', retryAfterSeconds: 900 },
        { status: 429, statusText: 'Too Many Requests' },
      );
    await settle();
    expect(alert()).toBe('Too many wrong passwords. Try again in a few minutes');
    expect(status()).toBe('');
  });
});
