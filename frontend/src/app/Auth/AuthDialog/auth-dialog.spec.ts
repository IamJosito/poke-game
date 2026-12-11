import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthStore } from '../../store/auth.store';
import { snapshotHtml } from '../../testing/html';
import { AuthDialogComponent } from './auth-dialog';

describe('AuthDialogComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup(form: 'login' | 'register' | 'forgot' = 'login') {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const authStore = TestBed.inject(AuthStore);
    if (form === 'login') {
      authStore.openLogin();
    } else if (form === 'forgot') {
      authStore.openForgot();
    } else {
      authStore.openRegister();
    }
    const fixture = TestBed.createComponent(AuthDialogComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    return { fixture, element, authStore };
  }

  it('shows the login form and says that logging in is optional', async () => {
    const { element } = await setup();

    expect(element.querySelector('h2')?.textContent?.trim()).toBe('Log in');
    expect(element.querySelector('app-login')).not.toBeNull();
    expect(element.querySelector('[data-testid="auth-benefit"]')?.textContent).toContain(
      'optional',
    );
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('shows the sign up form', async () => {
    const { element } = await setup('register');

    expect(element.querySelector('h2')?.textContent?.trim()).toBe('Sign up');
    expect(element.querySelector('app-register')).not.toBeNull();
  });

  it('shows the recovery of a forgotten password', async () => {
    const { element } = await setup('forgot');

    expect(element.querySelector('h2')?.textContent?.trim()).toBe('Recover password');
    expect(element.querySelector('app-forgot-password')).not.toBeNull();
  });

  it('closes with its button, with Escape or by clicking outside', async () => {
    const { element, authStore } = await setup();
    const dialog = element.querySelector('dialog')!;

    // A click on the form is not a click outside
    element.querySelector('form')!.click();
    expect(authStore.dialog()).toBe('login');

    dialog.click();
    expect(authStore.dialog()).toBeNull();

    authStore.openLogin();
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(authStore.dialog()).toBeNull();

    authStore.openLogin();
    element.querySelector<HTMLButtonElement>('[data-testid="close-auth"]')!.click();
    expect(authStore.dialog()).toBeNull();
  });
});
