import { NgOptimizedImage } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { LanguageService } from '../../../services/language.service';
import { TranslatePipe } from '../../../shared/TranslatePipe/translate.pipe';
import { ballSpriteUrl } from '../balls/ball-catalog';
import { BallDefinition, CaptureContext } from '../balls/ball.model';
import { BallEffect, ballEffects, EffectExample } from './ball-effects';
import { EffectGuideComponent } from './EffectGuide/effect-guide';
import { EffectIconComponent } from './EffectIcon/effect-icon';
import { EffectTooltipComponent, TooltipAnchor } from './EffectTooltip/effect-tooltip';

/**
 * Modal where the trainer picks the Poké Ball to throw, with what each one is good at, and
 * where the effects of the throws are explained.
 */
@Component({
  selector: 'app-ball-dialog',
  templateUrl: './ball-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    NgOptimizedImage,
    EffectGuideComponent,
    EffectIconComponent,
    EffectTooltipComponent,
  ],
})
export class BallDialogComponent {
  protected readonly language = inject(LanguageService).language;
  protected readonly spriteUrl = ballSpriteUrl;

  readonly balls = input.required<readonly BallDefinition[]>();
  readonly selected = input.required<BallDefinition>();
  /** The next throw, to show how strong each ball would be; `null` without a Pokémon */
  readonly context = input<CaptureContext | null>(null);
  readonly chosen = output<BallDefinition>();
  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly options = computed(() => {
    const context = this.context();
    return this.balls().map((ball) => ({
      ball,
      effects: ballEffects(ball.animation),
      power: context ? this.describe(ball.power(context)) : null,
    }));
  });

  protected readonly view = signal<'balls' | 'info'>('balls');
  /** The effect the info was opened for, if it was from a pill */
  protected readonly asked = signal<EffectExample | null>(null);
  /** The pill under the pointer or the focus */
  protected readonly tip = signal<(EffectExample & { anchor: TooltipAnchor }) | null>(null);

  constructor() {
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => {
      const dialog = this.dialog().nativeElement;
      dialog.showModal?.();
      dialog.querySelector<HTMLElement>('[data-select][aria-pressed="true"]')?.focus();
    });
  }

  protected explain({ target }: Event, effect: BallEffect, ball: BallDefinition): void {
    const { left, top, width, bottom } = (target as Element).getBoundingClientRect();
    this.tip.set({ effect, ball, anchor: { left, top, width, bottom } });
  }

  protected isExplained(effect: BallEffect, ball: BallDefinition): boolean {
    const tip = this.tip();
    return tip?.ball.id === ball.id && tip.effect.kind === effect.kind;
  }

  protected showInfo(asked: EffectExample | null = null): void {
    this.tip.set(null);
    this.asked.set(asked);
    this.view.set('info');
    this.dialog().nativeElement.scrollTop = 0;
  }

  protected showBalls(): void {
    this.view.set('balls');
  }

  /** Whether the press that may become a click started outside the dialog */
  private pressedOutside = false;

  protected press(event: MouseEvent): void {
    this.pressedOutside = this.isOutside(event);
  }

  /** A click on the backdrop closes; a drag that merely ends there does not */
  protected clickOutside(event: MouseEvent): void {
    if (this.pressedOutside && this.isOutside(event)) {
      this.close();
    }
  }

  protected close(event?: Event): void {
    // Escape: the parent removes the dialog
    event?.preventDefault();
    this.closed.emit();
  }

  /** The backdrop reports the dialog as its target, so only the position tells them apart */
  private isOutside({ target, clientX, clientY }: MouseEvent): boolean {
    const dialog = this.dialog().nativeElement;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    return (
      target === dialog && (clientX < left || clientX > right || clientY < top || clientY > bottom)
    );
  }

  /** `Infinity` never fails; the rest get two decimals at most */
  private describe(power: number): number | 'sure' {
    return power === Infinity ? 'sure' : Math.round(power * 100) / 100;
  }
}
