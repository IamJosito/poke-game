import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { LanguageService } from '../../../../services/language.service';
import { TranslatePipe } from '../../../../shared/TranslatePipe/translate.pipe';
import { DEFAULT_BALL } from '../../balls/ball-catalog';
import { EffectExample, effectGuide, KINDS } from '../ball-effects';
import { SeenEffectsService } from '../seen-effects.service';
import { EffectDemoComponent } from '../EffectDemo/effect-demo';
import { EffectIconComponent } from '../EffectIcon/effect-icon';

/**
 * What every effect of a throw the trainer has come across does, with a live example of the
 * chosen one. The examples are all thrown with the basic Poké Ball.
 */
@Component({
  selector: 'app-effect-guide',
  templateUrl: './effect-guide.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, EffectDemoComponent, EffectIconComponent],
  host: { class: 'block' },
})
export class EffectGuideComponent {
  protected readonly language = inject(LanguageService).language;

  /** The effect to show first, with the ball it was asked about */
  readonly start = input<EffectExample | null>(null);

  protected readonly exampleBall = DEFAULT_BALL;
  private readonly seenEffects = inject(SeenEffectsService);
  protected readonly groups = computed(() => effectGuide(this.seenEffects.seen()));
  protected readonly shown = linkedSignal(() => this.start() ?? this.groups()[0].examples[0]);
  protected readonly keys = computed(() => KINDS[this.shown().effect.kind]);
  private readonly run = signal(0);
  /** The demo on screen: a new number creates it again */
  protected readonly plays = computed(() => [{ id: this.run() }]);

  protected isShown({ effect }: EffectExample): boolean {
    const shown = this.shown().effect;
    return shown.kind === effect.kind && shown.style === effect.style;
  }

  protected show(example: EffectExample): void {
    this.shown.set(example);
    this.replay();
  }

  protected replay(): void {
    this.run.update((count) => count + 1);
  }
}
