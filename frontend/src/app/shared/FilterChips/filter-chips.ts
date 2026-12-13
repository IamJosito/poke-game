import {
  afterNextRender,
  afterRenderEffect,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

export type FilterOption = { id: string; label: string };

/** Pixels between two chips: `gap-2` */
const GAP = 8;

/**
 * How many chips show on one line of [available] pixels: all of them when they fit, and otherwise
 * those that leave room for the "more" button, one at least.
 */
export function fitCount(widths: readonly number[], more: number, available: number): number {
  const total = widths.reduce((sum, width) => sum + width + GAP, -GAP);
  if (!available || total <= available) {
    return widths.length;
  }
  let used = more;
  let count = 0;
  while (count < widths.length && used + GAP + widths[count] <= available) {
    used += GAP + widths[count];
    count++;
  }
  return Math.max(1, count);
}

/**
 * One row of filter chips. Those that do not fit in a line wait behind "More filters (N)", which
 * turns into "Fewer filters"; the chosen one is always in sight.
 */
@Component({
  selector: 'app-filter-chips',
  template: `
    <div #row class="relative flex flex-wrap gap-2" role="group" [attr.aria-label]="label()">
      @for (option of shown(); track option.id) {
        <button
          type="button"
          class="chip min-h-9 whitespace-nowrap"
          [class.chip--sub]="sub()"
          [attr.aria-pressed]="selected() === option.id"
          (click)="chosen.emit(option.id)"
          [attr.data-filter]="option.id"
        >
          {{ option.label }}
        </button>
      }
      @if (hidden()) {
        <button
          type="button"
          class="chip min-h-9 whitespace-nowrap border-dashed"
          [class.chip--sub]="sub()"
          [attr.aria-expanded]="expanded()"
          (click)="toggle()"
          data-more-filters
        >
          @if (expanded()) {
            {{ 'filters.less' | translate }}
          } @else {
            {{ 'filters.more' | translate: { count: hidden() } }}
          }
        </button>
      }
      <!-- Every chip and the button, unseen, to know how wide each one is -->
      <div
        #measure
        class="invisible absolute inset-x-0 top-0 flex h-0 overflow-hidden"
        aria-hidden="true"
      >
        @for (option of options(); track option.id) {
          <span class="chip shrink-0 whitespace-nowrap" [class.chip--sub]="sub()">{{
            option.label
          }}</span>
        }
        <span class="chip shrink-0 whitespace-nowrap" [class.chip--sub]="sub()">{{
          'filters.more' | translate: { count: options().length }
        }}</span>
      </div>
    </div>
  `,
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
})
export class FilterChipsComponent {
  readonly options = input.required<readonly FilterOption[]>();
  readonly selected = input.required<string>();
  /** What the group of filters is about */
  readonly label = input.required<string>();
  /** Filters inside the chosen one of another row, in the accent of the card */
  readonly sub = input(false, { transform: booleanAttribute });
  readonly chosen = output<string>();

  private readonly row = viewChild.required<ElementRef<HTMLElement>>('row');
  private readonly measured = viewChild.required<ElementRef<HTMLElement>>('measure');

  private readonly fitting = signal(Number.POSITIVE_INFINITY);
  protected readonly expanded = signal(false);
  protected readonly hidden = computed(() => Math.max(0, this.options().length - this.fitting()));

  /** The chips on screen: the chosen one takes the last place when it would be hidden */
  protected readonly shown = computed(() => {
    const options = this.options();
    if (this.expanded() || !this.hidden()) {
      return options;
    }
    const visible = options.slice(0, this.fitting());
    const chosen = options.find(({ id }) => id === this.selected());
    return !chosen || visible.includes(chosen) ? visible : [...visible.slice(0, -1), chosen];
  });

  constructor() {
    afterRenderEffect(() => {
      this.options();
      this.measure();
    });
    const destroyed = inject(DestroyRef);
    afterNextRender(() => {
      // Missing in the test DOM
      if (typeof ResizeObserver === 'undefined') {
        return;
      }
      const observer = new ResizeObserver(() => this.measure());
      observer.observe(this.row().nativeElement);
      destroyed.onDestroy(() => observer.disconnect());
    });
  }

  protected toggle(): void {
    this.expanded.update((expanded) => !expanded);
  }

  private measure(): void {
    const widths = [...this.measured().nativeElement.children].map(
      (chip) => (chip as HTMLElement).offsetWidth || 0,
    );
    const more = widths.pop() ?? 0;
    this.fitting.set(fitCount(widths, more, this.row().nativeElement.clientWidth));
  }
}
