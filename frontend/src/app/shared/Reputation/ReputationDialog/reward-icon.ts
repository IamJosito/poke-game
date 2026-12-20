import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** The tick of a claimed reward, or the padlock of one not reached */
@Component({
  selector: 'app-reward-icon',
  template: `
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      [attr.stroke-width]="icon() === 'check' ? 3 : 2.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      [attr.width]="size()"
      [attr.height]="size()"
    >
      @if (icon() === 'check') {
        <path d="M5 12l5 5 9-10" />
      } @else {
        <rect x="5" y="11" width="14" height="10" rx="2" />
        <path d="M8 11V7a4 4 0 0 1 8 0v4" />
      }
    </svg>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex', 'aria-hidden': 'true' },
})
export class RewardIconComponent {
  readonly icon = input.required<'check' | 'lock'>();
  readonly size = input(14);
}
