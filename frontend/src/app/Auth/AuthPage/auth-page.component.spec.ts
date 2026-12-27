import { SPECIES_COUNT } from '../../catalog/species';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { accessNavigation } from '../../testing/access';
import { snapshotHtml } from '../../testing/html';
import { AuthPageComponent, AuthForm } from './auth-page.component';

describe('AuthPageComponent', () => {
  async function setup(form: AuthForm) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { data: { form } } } },
      ],
    });
    const navigate = accessNavigation();
    const fixture = TestBed.createComponent(AuthPageComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    return { element, navigate };
  }

  it('shows the login form beside the welcome, with a way to go on without an account', async () => {
    const { element, navigate } = await setup('login');

    expect(element.querySelector('app-login')).not.toBeNull();
    expect(element.querySelectorAll('img[width="32"]')).toHaveLength(5);
    expect(element.textContent).toContain(
      `Catch, train and battle with the first ${SPECIES_COUNT} Pokémon.`,
    );
    expect(snapshotHtml(element)).toMatchSnapshot();

    element.querySelector<HTMLButtonElement>('[data-testid="continue-guest"]')!.click();
    expect(navigate).toHaveBeenLastCalledWith('/');
  });

  it('gives the sign up form the whole phone, with no logo above it', async () => {
    const { element } = await setup('register');

    expect(element.querySelector('app-register')).not.toBeNull();
    expect(element.querySelector('app-login')).toBeNull();
    expect(element.querySelector('.max-md\\:hidden')).not.toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('keeps the height of the steps of the recovery of the password', async () => {
    const { element } = await setup('forgot');

    expect(element.querySelector('app-forgot-password')).not.toBeNull();
    expect(element.querySelector('.pg-card')!.classList).toContain('min-h-[440px]');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });
});
