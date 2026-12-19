import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';

/** The attempts left in a minigame, as hearts that empty one by one */
@Component({
  selector: 'app-hearts',
  template: `
    <span
      class="flex gap-0.5"
      role="img"
      [attr.aria-label]="label() | translate: { count: left() }"
    >
      @for (full of hearts(); track $index) {
        <svg
          viewBox="0 0 24 24"
          class="h-4 w-4"
          [attr.fill]="full ? '#d6362f' : '#e5e7eb'"
          [attr.stroke]="full ? '#8f1d16' : '#9ca3af'"
          [attr.data-heart]="full ? 'full' : 'empty'"
          stroke-width="1.5"
          aria-hidden="true"
        >
          <path
            d="M12 21C5 16 2 12.5 2 8.5 2 5.5 4.3 3.5 7 3.5c2 0 3.8 1 5 2.8 1.2-1.8 3-2.8 5-2.8 2.7 0 5 2 5 5 0 4-3 7.500-10 12.5z"
          />
        </svg>
      }
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  host: { class: 'flex', 'data-attempts': '' },
})
export class HeartsComponent {
  readonly left = input.required<number>();
  readonly total = input.required<number>();
  /** Text that reads the hearts out, with the `count` left */
  readonly label = input.required<'memory.attempts' | 'reflex.attempts'>();

  protected readonly hearts = computed(() =>
    Array.from({ length: this.total() }, (_, index) => index < this.left()),
  );
}
