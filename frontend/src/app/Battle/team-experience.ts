import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, ViewEncapsulation } from '@angular/core';
import { AmountPipe } from '../shared/AmountPipe/amount.pipe';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { TeamExperienceRow } from './battle-view';

/**
 * The whole team with what each one gets of a beaten rival, in the block under the scene, once the
 * bar of the one fighting has gone up
 */
@Component({
  selector: 'app-team-experience',
  templateUrl: './team-experience.html',
  styleUrl: './team-experience.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AmountPipe, NgOptimizedImage, TranslatePipe],
  host: {
    role: 'status',
    'data-bt': 'teamexp',
    class: 'pg-out pg-teamexp',
  },
})
export class TeamExperienceComponent {
  readonly rows = input.required<readonly TeamExperienceRow[]>();
  readonly phone = input(false);
}
