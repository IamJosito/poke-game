import { ChangeDetectionStrategy, Component, input, ViewEncapsulation } from '@angular/core';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { ResultView } from './battle-view';

/** The result card of the minigames, with what a battle gave */
@Component({
  selector: 'app-result-card',
  templateUrl: './result-card.html',
  styleUrl: './result-card.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
})
export class ResultCardComponent {
  readonly result = input.required<ResultView>();
}
