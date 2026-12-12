import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/**
 * One item of a list: its picture (projected content), its name and how many there are, or
 * whether it is the one in use. Pressing it chooses it.
 */
@Component({
  selector: 'app-item-row',
  template: `
    <button
      type="button"
      class="flex min-h-[52px] w-full items-center gap-2.5 rounded-xl border-4 border-gray-200 bg-white px-2.5 py-1 text-left text-dex-ink hover:border-dex-orange focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-dex-orange aria-pressed:border-dex-orange aria-pressed:bg-dex-cream"
      [attr.aria-pressed]="selected()"
      (click)="picked.emit()"
    >
      <span class="flex h-10 w-10 shrink-0 items-center justify-center">
        <ng-content />
      </span>
      <span class="min-w-0 flex-1 font-bold leading-tight" data-item-name>{{ name() }}</span>
      @if (quantity() !== null) {
        <span class="font-bold tabular-nums text-gray-700" data-item-quantity
          >×{{ quantity() }}</span
        >
      }
      @if (inUse()) {
        <span
          class="whitespace-nowrap rounded-full bg-dex-ink px-2.5 text-xs font-bold text-white"
          data-in-use
          >{{ 'bag.inUse' | translate }}</span
        >
      }
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  host: { class: 'block' },
})
export class ItemRowComponent {
  readonly name = input.required<string>();
  /** Units there are; `null` for what is had only once */
  readonly quantity = input<number | null>(null);
  readonly inUse = input(false);
  readonly selected = input(false);
  readonly picked = output<void>();
}
