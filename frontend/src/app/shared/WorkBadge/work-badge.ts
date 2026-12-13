import { faHammer } from '@fortawesome/free-solid-svg-icons/faHammer';
import { IconComponent } from '../Icon/icon';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/** Marks a Pokémon that is working in the farm, so it cannot be released or moved */
@Component({
  selector: 'app-work-badge',
  template: `
    <span
      role="img"
      class="flex h-full w-full items-center justify-center rounded-full border border-white bg-dex-ink text-white shadow"
      [attr.aria-label]="'box.working' | translate"
    >
      <app-icon [icon]="icons.work" class="h-3/4 w-3/4" />
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, TranslatePipe],
  host: { class: 'pointer-events-none block' },
})
export class WorkBadgeComponent {
  protected readonly icons = { work: faHammer };
}
