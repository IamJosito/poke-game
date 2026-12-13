import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

const SHAPES = {
  row: 'min-h-[52px] gap-2.5 px-2.5 py-1 text-left',
  card: 'h-full min-h-28 flex-col justify-center gap-1 p-2 text-center',
};

/**
 * One item of a list: its picture (projected content), its name and how many there are, or
 * whether it is the one in use. Pressing it chooses it. It is a row or, in a grid, a card.
 */
@Component({
  selector: 'app-item-row',
  template: `
    <button
      type="button"
      class="flex w-full items-center rounded-xl border-4 border-gray-200 bg-white text-dex-ink hover:border-dex-orange focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-dex-orange aria-pressed:border-dex-orange aria-pressed:bg-dex-cream"
      [class]="shapes[layout()]"
      [attr.aria-pressed]="selected()"
      (click)="picked.emit()"
    >
      <span
        class="flex shrink-0 items-center justify-center"
        [class]="layout() === 'card' ? 'h-14 w-14' : 'h-10 w-10'"
      >
        <ng-content />
      </span>
      <span
        class="min-w-0 font-bold leading-tight"
        [class]="layout() === 'card' ? 'w-full break-words text-sm' : 'flex-1'"
        data-item-name
        >{{ name() }}</span
      >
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
  protected readonly shapes = SHAPES;
  readonly layout = input<keyof typeof SHAPES>('row');
  readonly name = input.required<string>();
  /** Units there are; `null` for what is had only once */
  readonly quantity = input<number | null>(null);
  readonly inUse = input(false);
  readonly selected = input(false);
  readonly picked = output<void>();
}
