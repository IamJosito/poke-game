import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { CardLayout } from '../../../models/trainer.model';
import { TrainerCardData } from './card-design';
import { ClassicCardComponent } from './classic-card';
import { CollectorCardComponent } from './collector-card';
import { HologramCardComponent } from './hologram-card';
import { JournalCardComponent } from './journal-card';
import { LeaguePassCardComponent } from './league-pass-card';
import { PassportCardComponent } from './passport-card';
import { PixelCardComponent } from './pixel-card';

/**
 * A design of the card drawn by its own component at full size and shrunk to the width it is
 * given, keeping its shape: wide on a big window and tall on a small one, as the card itself. It is only a
 * picture, so it is hidden from screen readers and nothing in it can be focused or pressed.
 */
@Component({
  selector: 'app-card-thumbnail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ClassicCardComponent,
    JournalCardComponent,
    PassportCardComponent,
    PixelCardComponent,
    LeaguePassCardComponent,
    HologramCardComponent,
    CollectorCardComponent,
  ],
  host: { 'aria-hidden': 'true', inert: '', class: 'card-thumbnail' },
  styleUrl: './card-thumbnail.scss',
  template: `
    <div
      #full
      class="full"
      [style.transform]="'scale(' + scale() + ')'"
      [style.visibility]="scale() ? null : 'hidden'"
    >
      @switch (layout()) {
        @case ('journal') {
          <app-journal-card [data]="data()" />
        }
        @case ('passport') {
          <app-passport-card [data]="data()" />
        }
        @case ('pixel') {
          <app-pixel-card [data]="data()" />
        }
        @case ('league-pass') {
          <app-league-pass-card [data]="data()" />
        }
        @case ('hologram') {
          <app-hologram-card [data]="data()" />
        }
        @case ('collector') {
          <app-collector-card [data]="data()" />
        }
        @default {
          <app-classic-card [data]="data()" />
        }
      }
    </div>
  `,
})
export class CardThumbnailComponent {
  readonly layout = input.required<CardLayout>();
  readonly data = input.required<TrainerCardData>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly full = viewChild.required<ElementRef<HTMLElement>>('full');
  /** How much the design is shrunk; 0 until it is measured in the browser */
  protected readonly scale = signal(0);

  constructor() {
    afterNextRender(() => {
      const host = this.host.nativeElement;
      const fit = () => {
        const full = this.full().nativeElement;
        const scale = full.offsetWidth ? host.clientWidth / full.offsetWidth : 0;
        this.scale.set(scale);
      };
      fit();
      // The box changes with the window, and so does the shape of the design
      const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
      observer?.observe(host);
      this.destroyRef.onDestroy(() => observer?.disconnect());
    });
  }
}
