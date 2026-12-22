import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { PgIconComponent } from '../../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { AdminStore } from '../../store/admin.store';

/** Asks for the password again before using the admin panel, on entering and after a 428 */
@Component({
  selector: 'app-confirm-password',
  templateUrl: './confirm-password.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, PgIconComponent],
})
export class ConfirmPasswordComponent {
  protected readonly adminStore = inject(AdminStore);
  protected readonly password = signal('');
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  protected update(event: Event): void {
    this.password.set((event.target as HTMLInputElement).value);
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (!this.password() || this.adminStore.pending()) {
      return;
    }
    if (!(await this.adminStore.confirm(this.password()))) {
      this.password.set('');
    }
  }

  /** Escape leaves the panel, like the cancel button */
  protected cancel(event: Event): void {
    event.preventDefault();
    void this.adminStore.cancel();
  }
}
