import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  viewChild,
} from '@angular/core';
import { AuthStore } from '../../store/auth.store';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { LoginComponent } from '../Login/login.component';
import { RegisterComponent } from '../Register/register.component';
import { ForgotPasswordComponent } from '../ForgotPassword/forgot-password.component';
import { PokeBallComponent } from '../../shared/PokeBall/poke-ball';
import { findCardStyle } from '../../Trainer/catalog/catalog';
import { TrainerStore } from '../../store/trainer.store';

/**
 * Modal to log in or sign up, over whatever page the trainer is on. Logging in is optional:
 * it only keeps their progress in an account, and what they caught so far moves to it.
 * It looks like the trainer card, in the style the trainer chose.
 */
@Component({
  selector: 'app-auth-dialog',
  templateUrl: './auth-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    LoginComponent,
    RegisterComponent,
    ForgotPasswordComponent,
    PokeBallComponent,
  ],
})
export class AuthDialogComponent {
  protected readonly authStore = inject(AuthStore);
  private readonly trainerStore = inject(TrainerStore);
  protected readonly cardStyle = computed(() => findCardStyle(this.trainerStore.cardStyleId()));

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  /** The dialog covers the whole window, so a click on it is a click outside the form */
  protected onClick(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) {
      this.authStore.closeDialog();
    }
  }

  /** Escape: the parent removes the dialog */
  protected cancel(event: Event): void {
    event.preventDefault();
    this.authStore.closeDialog();
  }
}
