import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { TranslatePipe } from '../../../../shared/TranslatePipe/translate.pipe';
import { ballSpriteUrl, DEFAULT_BALL } from '../../balls/ball-catalog';
import { BallAnimation } from '../../balls/ball.model';
import { CALM_MOTION } from '../../../../shared/reduced-motion';
import { CaptureAnimator, Stage } from '../../capture-animator';
import { EffectKind } from '../ball-effects';

/**
 * A small scene that throws the basic Poké Ball once, up to the part being explained, with the same
 * moves as the minigame. To play it again, create it again. Browser only.
 */
@Component({
  selector: 'app-effect-demo',
  templateUrl: './effect-demo.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  host: { class: 'block' },
})
export class EffectDemoComponent {
  private readonly animator = inject(CaptureAnimator);
  /** The example leaves out what the animation settings leave out */
  protected readonly calm = inject(CALM_MOTION)();
  protected readonly sprite = ballSpriteUrl(DEFAULT_BALL);

  readonly kind = input.required<EffectKind>();
  /** Where the effect explained comes from */
  readonly animation = input.required<BallAnimation>();

  private readonly scene = viewChild.required<ElementRef<HTMLElement>>('scene');
  private readonly thrown = viewChild.required<ElementRef<HTMLElement>>('thrown');
  private readonly mover = viewChild.required<ElementRef<HTMLElement>>('mover');
  private readonly target = viewChild.required<ElementRef<HTMLElement>>('target');
  private readonly overlay = viewChild.required<ElementRef<HTMLElement>>('overlay');
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  private destroyed = false;
  private particles: HTMLCanvasElement | null = null;

  constructor() {
    afterNextRender(() => void this.play());
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      if (this.particles) {
        this.animator.clear(this.particles);
      }
    });
  }

  private async play(): Promise<void> {
    const kind = this.kind();
    const canvas = this.canvas().nativeElement;
    const stage: Stage = {
      scene: this.scene().nativeElement,
      ball: this.thrown().nativeElement,
      mover: this.mover().nativeElement,
      target: this.target().nativeElement,
      overlay: this.overlay().nativeElement,
      canvas,
    };
    this.particles = canvas;
    // The trail only where it is the subject, so the other parts are seen clearly
    const animation = { ...this.animation(), trail: kind === 'trail' };
    const landing = this.animator.offset(stage.ball, stage.mover);

    await this.animator.fly(stage, animation, { x: 0, y: 0 }, landing);
    if (this.destroyed || kind === 'flight' || kind === 'trail') {
      return;
    }
    await this.animator.absorb(stage, animation, landing);
    if (this.destroyed || kind === 'impact') {
      return;
    }
    await this.animator.celebrate(stage, animation);
  }
}
