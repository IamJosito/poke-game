import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { GymLeader } from '../models/gym.model';
import { LanguageService } from '../services/language.service';
import { LeaderSpriteComponent } from '../shared/LeaderSprite/leader-sprite';
import { TypeLabelComponent } from '../shared/TypeLabel/type-label';
import { findGymLeader } from '../Trainer/catalog/rivals';
import { LeaderFactsComponent, LeaderNumbersComponent } from './leader-facts';

/** A gym leader in their gym, what they bring and, inside, the button to go on */
@Component({
  selector: 'app-leader-card',
  templateUrl: './leader-card.html',
  styleUrl: './leaders.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    LeaderFactsComponent,
    LeaderNumbersComponent,
    LeaderSpriteComponent,
    NgTemplateOutlet,
    TypeLabelComponent,
  ],
  host: { class: 'block min-h-0', 'data-leader-card': '', '[attr.data-id]': 'leader().id' },
})
export class LeaderCardComponent {
  private readonly language = inject(LanguageService);

  readonly leader = input.required<GymLeader>();
  readonly medal = input.required<number>();
  /** In the hard league, where nobody fights above level 50 */
  readonly hard = input(false);
  /** What is told over the button */
  readonly text = input('');
  readonly phone = input(false);

  protected readonly face = computed(() => findGymLeader(this.leader().id)!);
  protected readonly name = computed(() => this.face().name[this.language.language()]);
}
