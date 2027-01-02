import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { PgIconComponent } from '../PgIcon/pg-icon';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/** Marks a Pokémon that is working in the farm or left at the daycare, so it cannot be released or moved */
@Component({
  selector: 'app-work-badge',
  template: `
    <span
      role="img"
      class="flex h-full w-full items-center justify-center"
      [attr.aria-label]="(daycare() ? 'box.atDaycare' : 'box.working') | translate"
    >
      <app-pg-icon name="work" [size]="13" />
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PgIconComponent, TranslatePipe],
  host: { class: 'pointer-events-none block' },
})
export class WorkBadgeComponent {
  /** It is at the daycare, not on the farm */
  readonly daycare = input(false);
}
