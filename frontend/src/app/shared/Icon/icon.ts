import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type { IconDefinition } from '@fortawesome/free-solid-svg-icons';

/** Blank around a glyph, on its grid of 512, so it looks as big as the line drawings */
const MARGIN = 51;

/**
 * An icon of Font Awesome, as big as its box and in the colour of the text around it. Decorative:
 * whatever holds it names it. `flush` draws it edge to edge, without the margin.
 *
 * Import each icon from its own file (`free-solid-svg-icons/faHouse`): from the index, the icons of
 * the deferred screens end up in the initial bundle
 */
@Component({
  selector: 'app-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex shrink-0 items-center justify-center', 'aria-hidden': 'true' },
  template: `
    <svg
      class="h-full w-full overflow-visible fill-current"
      [attr.viewBox]="shown().viewBox"
      [attr.data-icon]="icon().iconName"
      focusable="false"
    >
      <path [attr.d]="shown().path" />
    </svg>
  `,
})
export class IconComponent {
  readonly icon = input.required<IconDefinition>();
  readonly flush = input(false, { transform: booleanAttribute });

  protected readonly shown = computed(() => {
    const [width, height, , , path] = this.icon().icon;
    const margin = this.flush() ? 0 : MARGIN;
    return {
      viewBox: `${-margin} ${-margin} ${width + margin * 2} ${height + margin * 2}`,
      // Only the duotone icons, which are not free, have more than one path
      path: path as string,
    };
  });
}
