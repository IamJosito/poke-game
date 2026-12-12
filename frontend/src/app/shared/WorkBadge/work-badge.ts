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
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        class="h-3/4 w-3/4 fill-none stroke-current stroke-[2.5]"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M14 6l4 4M4 20l9-9M12 4c3-1 6 0 8 2-2 0-3 1-3 3l-2-2-3 1z" />
      </svg>
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  host: { class: 'pointer-events-none block' },
})
export class WorkBadgeComponent {}
