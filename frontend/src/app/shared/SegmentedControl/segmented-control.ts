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
    <div class="pg-seg pg-full" role="radiogroup" [attr.aria-labelledby]="labelledBy()">
      @for (option of options(); track option.id) {
        <button
          type="button"
          role="radio"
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
