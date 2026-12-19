import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  untracked,
  viewChild,
} from '@angular/core';
import { ballSpriteUrl, throwAnimation } from '../../Minigames/CircleCatch/balls/ball-catalog';
import { BallDefinition } from '../../Minigames/CircleCatch/balls/ball.model';
import { CaptureAnimator, Stage } from '../../Minigames/CircleCatch/capture-animator';
import { SoundService } from '../../sound/sound.service';
import { spriteUrl } from '../../transformer/pokemon.transformer';
import { CALM_MOTION } from '../reduced-motion';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/** The Pokémon the preview throws at: a Pikachu */
const TARGET_ID = 25;

/**
 * A scene that throws a ball at a Pokémon with the flight, impact and particles of a throw effect,
 * the same moves as the minigame. It throws again whenever the ball, the effect or `replay` change.
 * Browser only.
 */
@Component({
  selector: 'app-throw-preview',
  templateUrl: './throw-preview.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  host: { class: 'block' },
})
export class ThrowPreviewComponent {
  private readonly animator = inject(CaptureAnimator);
  private readonly sound = inject(SoundService);
  protected readonly calm = inject(CALM_MOTION)();
  protected readonly target = spriteUrl(TARGET_ID);

  /** The ball that flies */
  readonly ball = input.required<BallDefinition>();
  /** The ball whose flight, impact and particles are played */
  readonly effect = input.required<BallDefinition>();
  /** Changes each time the throw has to be played again */
  readonly replay = input(0);

  protected readonly sprite = () => ballSpriteUrl(this.ball());

  private readonly scene = viewChild.required<ElementRef<HTMLElement>>('scene');
  private readonly thrown = viewChild.required<ElementRef<HTMLElement>>('thrown');
  private readonly mover = viewChild.required<ElementRef<HTMLElement>>('mover');
  private readonly victim = viewChild.required<ElementRef<HTMLElement>>('victim');
  private readonly overlay = viewChild.required<ElementRef<HTMLElement>>('overlay');
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  /** Each throw has a number; the one that is not the latest stops where it is */
  private run = 0;
  private ready = false;

  constructor() {
    afterNextRender(() => {
      this.ready = true;
      void this.play();
    });
    effect(() => {
      this.ball();
      this.effect();
      this.replay();
      if (this.ready) {
        untracked(() => void this.play());
      }
    });
    inject(DestroyRef).onDestroy(() => {
      this.run++;
      this.animator.clear(this.canvas().nativeElement);
    });
  }

  private async play(): Promise<void> {
    const run = ++this.run;
    const canvas = this.canvas().nativeElement;
    const stage: Stage = {
      scene: this.scene().nativeElement,
      ball: this.thrown().nativeElement,
      mover: this.mover().nativeElement,
      target: this.victim().nativeElement,
      overlay: this.overlay().nativeElement,
      canvas,
    };
    this.animator.clear(canvas);
    this.animator.reset(stage);
    const animation = throwAnimation(this.ball(), this.effect());
    const landing = this.animator.offset(stage.ball, stage.mover);
    this.sound.play('throw');

    await this.animator.fly(stage, animation, { x: 0, y: 0 }, landing);
    if (run !== this.run) {
      return;
    }
    await this.animator.absorb(stage, animation, landing);
    if (run !== this.run) {
      return;
    }
    await this.animator.celebrate(stage, animation);
  }
}
