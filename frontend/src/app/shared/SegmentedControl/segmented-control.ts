import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  output,
} from '@angular/core';

export type Segment = { id: string; label: string };

/** Keys that move the choice, and how far */
const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };

/** A few options in one bar, of which one is chosen. It behaves as a group of radio buttons */
@Component({
  selector: 'app-segmented-control',
  template: `
    <div
      class="flex gap-1 rounded-full border-4 border-dex-ink bg-dex-ink"
      role="radiogroup"
      [attr.aria-labelledby]="labelledBy()"
    >
      @for (option of options(); track option.id) {
        <button
          type="button"
          role="radio"
          class="min-h-11 flex-1 rounded-full px-1.5 font-bold text-white hover:brightness-125 focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-dex-orange aria-checked:bg-dex-orange sm:px-3 md:min-h-10"
          [attr.aria-checked]="selected() === option.id"
          [tabindex]="selected() === option.id ? 0 : -1"
          (click)="chosen.emit(option.id)"
          (keydown)="move($event, $index)"
          [attr.data-segment]="option.id"
        >
          {{ option.label }}
        </button>
      }
    </div>
  `,
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SegmentedControlComponent {
  readonly options = input.required<readonly Segment[]>();
  readonly selected = input.required<string>();
  /** Id of the text that names the group */
  readonly labelledBy = input.required<string>();
  readonly chosen = output<string>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** The arrows choose the next option, around both ends, and take the focus with them */
  protected move(event: KeyboardEvent, index: number): void {
    const step = STEPS[event.key];
    if (!step) {
      return;
    }
    event.preventDefault();
    const options = this.options();
    const next = (index + step + options.length) % options.length;
    this.host.nativeElement.querySelectorAll('button')[next].focus();
    this.chosen.emit(options[next].id);
  }
}
