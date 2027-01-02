import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { GymLeader, HARD_LEVEL } from '../models/gym.model';
import { LanguageService } from '../services/language.service';
import { LeaderSpriteComponent } from '../shared/LeaderSprite/leader-sprite';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { TypeLabelComponent } from '../shared/TypeLabel/type-label';
import { findGymLeader } from '../Trainer/catalog/rivals';

/** How many Pokémon a gym leader brings, their levels and the one they ask for */
@Component({
  selector: 'app-leader-numbers',
  templateUrl: './leader-numbers.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  host: { class: 'block' },
})
export class LeaderNumbersComponent {
  readonly leader = input.required<GymLeader>();
  /** In the hard league: there is no level to reach, but one nobody goes over */
  readonly hard = input(false);
  /** No level is asked for, as in the weekly challenge */
  readonly anyLevel = input(false);

  protected readonly cap = HARD_LEVEL;
}

/** A gym leader in their gym and what they bring: the top of a card of a wide screen */
@Component({
  selector: 'app-leader-facts',
  templateUrl: './leader-facts.html',
  styleUrl: './leaders.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LeaderNumbersComponent, LeaderSpriteComponent, TranslatePipe, TypeLabelComponent],
  host: { class: 'flex flex-col gap-2.5' },
})
export class LeaderFactsComponent {
  private readonly language = inject(LanguageService);

  readonly leader = input.required<GymLeader>();
  /** Told under the name; without it the scene is a bit lower, as where the team is chosen */
  readonly medal = input<number | null>(null);
  readonly hard = input(false);
  readonly anyLevel = input(false);

  protected readonly face = computed(() => findGymLeader(this.leader().id)!);
  protected readonly name = computed(() => this.face().name[this.language.language()]);
}
