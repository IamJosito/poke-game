import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** A gym medal, by its number from 1; the one that is not won is only a shadow. Decorative */
@Component({
  selector: 'app-medal',
  template: '',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      flex-shrink: 0;
      width: var(--medal-size);
      height: var(--medal-size);
      /* The eight come in one strip */
      background: url(/assets/ui/sprites/medallas.png)
        calc((var(--medal) - 1) * -1 * var(--medal-size)) 0 / calc(8 * var(--medal-size))
        var(--medal-size);
      image-rendering: pixelated;
    }
    :host(.missing) {
      /* Whoever puts it may want it fainter */
      filter: brightness(0) opacity(var(--missing, 0.4));
    }
  `,
  // A class and not a style, so whoever puts it can hide it by the size of the screen
  host: {
    class: 'block',
    '[style.--medal]': 'number()',
    '[style.--medal-size]': "size() + 'px'",
    '[class.missing]': 'missing()',
  },
})
export class MedalComponent {
  readonly number = input.required<number>();
  readonly size = input(32);
  readonly missing = input(false);
}
