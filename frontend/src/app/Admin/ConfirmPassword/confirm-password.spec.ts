import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { ADMIN_URL } from '../../services/admin.service';
import { snapshotHtml } from '../../testing/html';
import { ConfirmPasswordComponent } from './confirm-password';

const CONFIRM_URL = `${ADMIN_URL}/confirm`;

describe('ConfirmPasswordComponent', () => {
  afterEach(() => vi.restoreAllMocks());

  async function setup() {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(ConfirmPasswordComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const input = element.querySelector<HTMLInputElement>('#admin-password')!;
    const enter = element.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    const typePassword = async (password: string) => {
      input.value = password;
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    const submit = async () => {
      element.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
      await fixture.whenStable();
    };
    return {
      fixture,
      element,
      input,
      enter,
      typePassword,
      submit,
      navigate,
      http: TestBed.inject(HttpTestingController),
    };
  }

  it('asks for the password, and says when it is wrong', async () => {
    const { fixture, element, enter, typePassword, submit, http, input } = await setup();
    expect(enter.disabled).toBe(true);
    await submit();
    http.expectNone(CONFIRM_URL);

    await typePassword('Wrong-1234');
    expect(enter.disabled).toBe(false);
    await submit();
    const request = http.expectOne(CONFIRM_URL);
    expect(request.request.body).toEqual({ password: 'Wrong-1234' });
    request.flush({ error: 'wrong password' }, { status: 400, statusText: 'Bad Request' });
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();

    expect(element.querySelector('[data-confirm-error]')?.textContent?.trim()).toBe(
      'Wrong password. After several failures you will have to wait.',
    );
    expect(input.value).toBe('');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('confirms the right password', async () => {
    const { fixture, element, typePassword, submit, http } = await setup();

    await typePassword('Pikachu-1234');
    await submit();
    http.expectOne(CONFIRM_URL).flush({ expiresAt: '2999-01-01T00:00:00Z' });
    await fixture.whenStable();

    expect(element.querySelector('[data-confirm-error]')).toBeNull();
  });

  it('leaves the panel when cancelled or closed with Escape', async () => {
    const { element, navigate } = await setup();

    element.querySelector<HTMLButtonElement>('button[type="button"]')!.click();
    expect(navigate).toHaveBeenCalledWith('/');

    element.querySelector('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(navigate).toHaveBeenCalledTimes(2);
  });
});
