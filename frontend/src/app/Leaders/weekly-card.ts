import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { WeeklyChallenge } from '../models/gym.model';
import { LanguageService } from '../services/language.service';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { findGymLeader } from '../Trainer/catalog/rivals';

/** Where the team of the weekly challenge is chosen */
export const WEEKLY_TEAM_PATH = '/leaders/challenge/team';

/** The weekly challenge, over the leaders: to be won, or already won until Monday */
@Component({
  selector: 'app-weekly-card',
  templateUrl: './weekly-card.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PgIconComponent, RouterLink, TranslatePipe],
  host: { class: 'block shrink-0' },
})
export class WeeklyCardComponent {
  private readonly language = inject(LanguageService);

  readonly challenge = input.required<WeeklyChallenge>();
  readonly phone = input(false);

  protected readonly path = WEEKLY_TEAM_PATH;
  protected readonly name = computed(
    () => findGymLeader(this.challenge().leader)?.name[this.language.language()] ?? '',
  );
}
