import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { SPECIES_COUNT } from '../../catalog/species';
import { AuthStore } from '../../store/auth.store';
import { menuIconUrl } from '../../transformer/pokemon.transformer';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { ForgotPasswordComponent } from '../ForgotPassword/forgot-password.component';
import { LoginComponent } from '../Login/login.component';
import { RegisterComponent } from '../Register/register.component';

export type AuthForm = 'login' | 'register' | 'forgot';

/** Bulbasaur, Charmander, Squirtle and Pikachu welcome the trainer, as on the loading screen */
const GREETERS = [1, 4, 7, 25];

/**
 * Logging in, signing up and recovering the password, each on a screen of its own with no menu
 * or tab bar. Logging in is optional: «Continue without an account» goes back to the game.
 */
@Component({
  selector: 'app-auth-page',
  templateUrl: './auth-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, LoginComponent, RegisterComponent, ForgotPasswordComponent],
})
export class AuthPageComponent {
  protected readonly form: AuthForm = inject(ActivatedRoute).snapshot.data['form'];
  protected readonly greeters = GREETERS.map(menuIconUrl);
  protected readonly speciesCount = SPECIES_COUNT;

  private readonly authStore = inject(AuthStore);

  /** On a phone the sign-up form takes the whole screen, with no logo above it */
  protected readonly heroClass = this.form === 'register' ? 'max-md:hidden' : '';

  /** The steps after the first (the code, the new password) keep the height of the tallest */
  protected readonly cardClass = computed(() =>
    this.form === 'forgot' || this.authStore.verification() ? 'min-h-[440px] md:min-h-[470px]' : '',
  );
}
