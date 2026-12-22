import { NgOptimizedImage } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  output,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthStore } from '../../store/auth.store';
import { ReputationStore } from '../../store/reputation.store';
import { TrainerStore } from '../../store/trainer.store';
import { SoundService } from '../../sound/sound.service';
import { trainerSpriteUrl } from '../../transformer/trainer.transformer';
import { PageLeaveService } from '../can-leave.guard';
import { LanguageSelectorComponent } from '../LanguageSelector/language-selector';
import { ADMIN_ITEM, SETTINGS_ITEM } from '../Navigation/nav-items';
import { PgIconComponent } from '../PgIcon/pg-icon';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/**
 * The «More» sheet of the bottom bar of a phone: what has no tab (the trainer card, the
 * reputation, the settings and the admin panel), the sound, the language and the session.
 */
@Component({
  selector: 'app-more-sheet',
  templateUrl: './more-sheet.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgOptimizedImage,
    RouterLink,
    PgIconComponent,
    TranslatePipe,
    LanguageSelectorComponent,
  ],
})
export class MoreSheetComponent {
  protected readonly authStore = inject(AuthStore);
  private readonly trainerStore = inject(TrainerStore);
  private readonly reputation = inject(ReputationStore);
  private readonly sound = inject(SoundService);
  private readonly pageLeave = inject(PageLeaveService);

  /** The sheet has been dismissed, so the parent can remove it */
  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly settings = SETTINGS_ITEM;
  protected readonly admin = ADMIN_ITEM;
  protected readonly spriteUrl = computed(() => trainerSpriteUrl(this.trainerStore.spriteId()));
  protected readonly level = computed(() => this.reputation.reputation()?.level ?? null);
  protected readonly canAdmin = computed(
    () => this.authStore.isAdmin() || this.authStore.isTester(),
  );
  protected readonly muted = () => this.sound.settings().muted;

  constructor() {
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  protected close(event?: Event): void {
    // Escape: the parent removes the sheet
    event?.preventDefault();
    this.closed.emit();
  }

  /** The sheet covers the whole window, so a click on the dialog itself is a click outside */
  protected onClick(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) {
      this.close();
    }
  }

  protected toggleSound(): void {
    const muted = !this.muted();
    this.sound.update({ muted });
    this.sound.play('select');
  }

  protected logIn(): void {
    this.close();
    this.authStore.openLogin();
  }

  protected logOut(): void {
    this.pageLeave.leave(() => void this.authStore.logout());
    this.close();
  }
}
