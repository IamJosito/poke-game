import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { SessionStorageService } from '../../services/session-storage.service';
import { ReputationStore } from '../../store/reputation.store';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';
import { ReputationBarComponent } from './reputation-bar';
import { ReputationDialogComponent } from './ReputationDialog/reputation-dialog';

/**
 * The reputation of the trainer in the title bar, next to the wallet: their level and how far the
 * next one is. Only an account has one, so a visitor sees nothing. Pressing it opens what it is
 * and how it is earned.
 */
@Component({
  selector: 'app-reputation',
  templateUrl: './reputation.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, ReputationBarComponent, ReputationDialogComponent],
})
export class ReputationComponent {
  private readonly store = inject(ReputationStore);
  private readonly session = inject(SessionStorageService);

  /** Shown once the server has said it, and only with a session */
  protected readonly reputation = computed(() =>
    this.session.token() ? this.store.reputation() : null,
  );
  protected readonly open = signal(false);
  private readonly opener = viewChild<ElementRef<HTMLButtonElement>>('opener');

  constructor() {
    this.store.show();
  }

  /** Back to the button, so the keyboard does not lose its place */
  protected close(): void {
    this.open.set(false);
    this.opener()?.nativeElement.focus();
  }
}
