import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MEDAL_COUNT } from '../services/medals';
import { MedalComponent } from '../shared/Medal/medal';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { GymStore } from '../store/gym.store';

/** The hard mode before it opens: what it is and how many of the 8 medals of normal are won */
@Component({
  selector: 'app-hard-closed',
  templateUrl: './hard-closed.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MedalComponent, PgIconComponent, TranslatePipe],
  host: { class: 'flex flex-col max-md:h-[440px] md:min-h-0 md:flex-1', 'data-hard-closed': '' },
})
export class HardClosedComponent {
  readonly phone = input(false);

  protected readonly won = inject(GymStore).medals;
  protected readonly all = MEDAL_COUNT;
  protected readonly medals = Array.from({ length: MEDAL_COUNT }, (_, index) => index + 1);
}
