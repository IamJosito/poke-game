import { ChangeDetectionStrategy, Component } from '@angular/core';
import { PgIconComponent } from '../PgIcon/pg-icon';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/** The leagues there are: the normal one and the hard one, which cannot be played yet */
@Component({
  selector: 'app-gym-difficulty',
  template: `
    <div class="pg-seg" role="group" [attr.aria-label]="'gyms.mode' | translate">
      <button type="button" aria-pressed="true">{{ 'gyms.normal' | translate }}</button>
      <button
        type="button"
        class="cursor-not-allowed"
        aria-pressed="false"
        disabled
        [attr.aria-label]="'gyms.hardLocked' | translate"
        [title]="'nav.soon' | translate"
        data-hard
      >
        <app-pg-icon name="lock" [size]="14" />{{ 'gyms.hard' | translate }}
      </button>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PgIconComponent, TranslatePipe],
  host: { class: 'block shrink-0' },
})
export class GymDifficultyComponent {}
