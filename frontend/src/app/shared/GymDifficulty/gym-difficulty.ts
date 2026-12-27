import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { GymDifficulty } from '../../models/gym.model';
import { pageDifficulty } from '../../services/gym-difficulty';
import { PgIconComponent } from '../PgIcon/pg-icon';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/**
 * Which of the two leagues the page is about, the normal one or the hard one. It is kept in the address,
 * which the page reads with `pageDifficulty`
 */
@Component({
  selector: 'app-gym-difficulty',
  template: `
    <div class="pg-seg" role="group" [attr.aria-label]="'gyms.mode' | translate">
      <button
        type="button"
        [attr.aria-pressed]="difficulty() === 'normal'"
        (click)="choose('normal')"
        data-normal
      >
        {{ 'gyms.normal' | translate }}
      </button>
      <button
        type="button"
        [attr.aria-pressed]="difficulty() === 'hard'"
        [attr.aria-label]="locked() ? ('gyms.hardLocked' | translate) : null"
        (click)="choose('hard')"
        data-hard
      >
        @if (locked()) {
          <app-pg-icon name="lock" [size]="14" />
        }
        {{ 'gyms.hard' | translate }}
      </button>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PgIconComponent, TranslatePipe],
  host: { class: 'block shrink-0' },
})
export class GymDifficultyComponent {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  /** The hard one cannot be played yet: it can be chosen all the same, to see what is missing */
  readonly locked = input(false);

  protected readonly difficulty = pageDifficulty();

  protected choose(difficulty: GymDifficulty): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { difficulty: difficulty === 'hard' ? difficulty : null },
      queryParamsHandling: 'merge',
      // The way back is the page before, not the other league
      replaceUrl: true,
    });
  }
}
