import { NgOptimizedImage } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { LanguageService } from '../../../services/language.service';
import { PgIconComponent } from '../../../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../../../shared/TranslatePipe/translate.pipe';
import { ballCount } from '../ball-inventory.service';
import { ballSpriteUrl, DEFAULT_BALL, throwAnimation } from '../balls/ball-catalog';
import { BallDefinition } from '../balls/ball.model';
import { BallEffect, ballEffects, EffectExample } from './ball-effects';
import { EffectGuideComponent } from './EffectGuide/effect-guide';
import { EffectTooltipComponent, TooltipAnchor } from './EffectTooltip/effect-tooltip';
import { SeenEffectsService } from './seen-effects.service';
import { EmptyStateComponent } from '../../../shared/EmptyState/empty-state';
import { anchorOf } from '../../../shared/Tooltip/tooltip-position';

/**
 * Modal where the trainer picks the Poké Ball to throw, with how many are left of each, and where
 * the effects of the throws are explained. Every ball catches the same but the
 * Master Ball, which always does.
 */
@Component({
  selector: 'app-ball-dialog',
  templateUrl: './ball-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PgIconComponent,
    EmptyStateComponent,
    TranslatePipe,
    NgOptimizedImage,
    EffectGuideComponent,
    EffectTooltipComponent,
    RouterLink,
  ],
})
export class BallDialogComponent {
  protected readonly language = inject(LanguageService).language;
  protected readonly spriteUrl = ballSpriteUrl;
  protected readonly basicBall = DEFAULT_BALL;
  protected readonly ballCount = ballCount;

  readonly balls = input.required<readonly BallDefinition[]>();
  readonly selected = input.required<BallDefinition>();
  /** Units left of each ball; `null` where they are not counted */
  readonly counts = input<ReadonlyMap<string, number> | null>(null);
  readonly chosen = output<BallDefinition>();
  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly options = computed(() => {
    const counts = this.counts();
    return this.balls().map((ball) => {
      const animation = throwAnimation(ball);
      return {
        ball,
        animation,
        effects: ballEffects(animation),
        left: counts ? (counts.get(ball.name) ?? 0) : null,
      };
    });
  });

  /** The ball in the hand, whose effects are listed under the others */
  protected readonly current = computed(
    () => this.options().find(({ ball }) => ball.id === this.selected().id) ?? null,
  );

  protected readonly view = signal<'balls' | 'info'>('balls');
  /** The effect the info was opened for, if it was from a pill */
  protected readonly asked = signal<EffectExample | null>(null);
  /** The pill under the pointer or the focus */
  protected readonly tip = signal<{
    effect: BallEffect;
    ball: BallDefinition;
    anchor: TooltipAnchor;
  } | null>(null);

  constructor() {
    // The guide keeps the effects of every ball offered, also once they are spent
    const seenEffects = inject(SeenEffectsService);
    effect(() => {
      const balls = this.balls();
      untracked(() => seenEffects.see(balls.map(({ animation }) => animation)));
    });
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => {
      const dialog = this.dialog().nativeElement;
      dialog.showModal?.();
      dialog.querySelector<HTMLElement>('[data-select][aria-pressed="true"]')?.focus();
    });
  }

  protected explain({ target }: Event, effect: BallEffect, ball: BallDefinition): void {
    this.tip.set({ effect, ball, anchor: anchorOf(target as Element) });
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
}
