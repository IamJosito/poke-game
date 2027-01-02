import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { AuthStore } from '../store/auth.store';
import { DaycareStore } from '../store/daycare.store';
import { FarmStore } from '../store/farm.store';
import { MineStore } from '../store/mine.store';
import { MotionStore } from '../store/motion.store';

/** Where to gather materials: the farm, the mine, the daycare and the zones to come */
@Component({
  selector: 'app-idle',
  templateUrl: './idle.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, RouterLink, ScreenComponent, PgIconComponent],
})
export class IdleComponent {
  protected readonly farm = inject(FarmStore);
  protected readonly mine = inject(MineStore);
  protected readonly daycare = inject(DaycareStore);
  protected readonly authStore = inject(AuthStore);
  protected readonly motion = inject(MotionStore);

  constructor() {
    this.farm.show();
    this.mine.show();
    this.daycare.show();
  }
}
