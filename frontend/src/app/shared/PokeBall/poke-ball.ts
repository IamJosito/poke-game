import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Decorative Poké Ball icon, grey when it is not filled */
@Component({
  selector: 'app-poke-ball',
  template: `
    <svg viewBox="0 0 32 32" class="h-full w-full" aria-hidden="true">
      <circle cx="16" cy="16" r="15" [attr.fill]="filled() ? '#ffffff' : '#c3c7cf'" />
      <path d="M1 16a15 15 0 0 1 30 0Z" [attr.fill]="filled() ? '#e8403a' : '#8d93a1'" />
      <path d="M1 16h30" stroke="#33384a" stroke-width="3" />
      <circle cx="16" cy="16" r="5" fill="#ffffff" stroke="#33384a" stroke-width="3" />
      <circle cx="16" cy="16" r="15" fill="none" stroke="#33384a" stroke-width="2" />
    </svg>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-block shrink-0' },
})
export class PokeBallComponent {
  readonly filled = input(true);
}
