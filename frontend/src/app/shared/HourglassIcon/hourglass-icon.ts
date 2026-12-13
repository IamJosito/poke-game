import { ChangeDetectionStrategy, Component } from '@angular/core';
import { faHourglassHalf } from '@fortawesome/free-solid-svg-icons';

const [width, height, , , path] = faHourglassHalf.icon;

/** The hourglass of a batch that expires, in the colour of the text around it. Decorative */
@Component({
  selector: 'app-hourglass-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex shrink-0 items-center justify-center', 'aria-hidden': 'true' },
  template: `
    <svg class="h-full w-full fill-current" [attr.viewBox]="viewBox" focusable="false">
      <path [attr.d]="path" />
    </svg>
  `,
})
export class HourglassIconComponent {
  protected readonly viewBox = `0 0 ${width} ${height}`;
  protected readonly path = path as string;
}
