import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  ViewEncapsulation,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { typeColor } from '../shared/TypeLabel/type-style';
import { TrainerPresentation } from './trainer-presentation';

/**
 * The trainer alone on the scene, with their card, and the ball they throw as they leave. It only
 * draws what it is given: the director of the battle moves it
 */
@Component({
  selector: 'app-trainer-intro',
  templateUrl: './trainer-intro.html',
  styleUrl: './trainer-intro.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, TranslatePipe],
  host: { class: 'contents' },
})
export class TrainerIntroComponent {
  readonly trainer = input.required<TrainerPresentation>();
  readonly phone = input(false);

  protected readonly pips = computed(() =>
    Array.from({ length: this.trainer().pokemon }, (_, index) => index),
  );
  protected readonly type = computed(() => {
    const type = this.trainer().type;
    return type ? { key: `types.${type}` as const, color: typeColor(type) } : null;
  });
}
