import { ChangeDetectionStrategy, Component, input, ViewEncapsulation } from '@angular/core';
import { StatValues } from '../models/capture.model';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { StatsView } from './battle-view';

/** Each stat after a level or an evolution, as "before → new" with what it went up */
@Component({
  selector: 'app-stats-card',
  templateUrl: './stats-card.html',
  styleUrl: './stats-card.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  host: {
    role: 'status',
    'data-bt': 'statcard',
    '[class.evolution]': "stats().kind === 'evolution'",
  },
})
export class StatsCardComponent {
  readonly stats = input.required<StatsView>();
  readonly phone = input(false);

  protected statKey(key: keyof StatValues) {
    return `battleStatShort.${key}` as const;
  }
}
