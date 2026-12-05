import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { EffectSymbol } from '../ball-effects';

/** The symbol of an effect, in the colour of the text around it. Decorative: a name goes with it */
@Component({
  selector: 'app-effect-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex h-3.5 w-3.5 shrink-0 items-center justify-center', 'aria-hidden': 'true' },
  template: `
    @let shown = symbol();
    @if ('glyph' in shown) {
      <span class="effect-glyph">{{ shown.glyph }}</span>
    } @else {
      <svg
        class="h-full w-full fill-current"
        [attr.viewBox]="shown.viewBox"
        [attr.data-icon]="shown.name"
        focusable="false"
      >
        <path [attr.d]="shown.path" />
      </svg>
    }
  `,
})
export class EffectIconComponent {
  readonly symbol = input.required<EffectSymbol>();
}
