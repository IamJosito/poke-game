import { ChangeDetectionStrategy, Component, input, ViewEncapsulation } from '@angular/core';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { EvolutionView } from './battle-view';

/** The evolution over the scene: both species in the same place, rays and the stamp */
@Component({
  selector: 'app-evolution-layer',
  templateUrl: './evolution-layer.html',
  styleUrl: './evolution-layer.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  host: { 'data-bt': 'evolayer' },
})
export class EvolutionLayerComponent {
  readonly evolution = input.required<EvolutionView>();
}
