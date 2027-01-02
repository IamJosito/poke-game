import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { CardLayout } from '../../models/trainer.model';

/** The colours that stand for each design in its miniature */
const BACKGROUNDS: Record<CardLayout, string> = {
  classic: 'linear-gradient(130deg, #cf2a41, #a81c32)',
  passport: 'linear-gradient(130deg, #7a2f3a, #4c1a24)',
  'league-pass': 'linear-gradient(130deg, #2a5cb8, #1a3a7a)',
  pixel: 'linear-gradient(130deg, #3f8f5a, #1f5a36)',
  hologram: 'linear-gradient(130deg, #8a63e0, #3aa7c9)',
  journal: 'linear-gradient(130deg, #b98b52, #7a5630)',
  collector: 'linear-gradient(130deg, var(--deep), #c98a12)',
  iridescent: 'linear-gradient(100deg, #3b2a8c, #5c3596 40%, #1d6a86 75%, #17705e)',
};

/**
 * Miniature of a design of the trainer card: its colours, the character and the name. It takes the
 * height it is given, and it is only a picture.
 */
@Component({
  selector: 'app-design-swatch',
  template: `
    <span class="pg-swatch" [style.background]="background[layout()]">
      <img [ngSrc]="sprite()" alt="" width="96" height="96" class="pg-pixel" />
      <span class="min-w-0 flex-1 pb-1">
        <b class="block truncate">{{ name() }}</b>
        <span class="mt-[5px] block h-1.5 rounded-full bg-white/55"></span>
        <span class="mt-[5px] block h-1.5 w-[70%] rounded-full bg-white/35"></span>
      </span>
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage],
  host: { class: 'block', 'aria-hidden': 'true' },
})
export class DesignSwatchComponent {
  readonly layout = input.required<CardLayout>();
  readonly sprite = input.required<string>();
  readonly name = input.required<string>();

  protected readonly background = BACKGROUNDS;
}
