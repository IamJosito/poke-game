import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** The four-point sparkle that stands for shiny tokens where their sprite is not used */
@Component({
  selector: 'app-sparkle',
  template: `<svg
    viewBox="0 0 24 24"
    [attr.width]="size()"
    [attr.height]="size()"
    aria-hidden="true"
    fill="currentColor"
  >
    <path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z" />
  </svg>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
})
export class SparkleComponent {
  readonly size = input(18);
}
