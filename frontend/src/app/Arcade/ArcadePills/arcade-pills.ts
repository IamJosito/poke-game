import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { WildEncounter } from '../../Minigames/wild-encounter';
import { ArcadeStore } from '../../store/arcade.store';
import { AuthStore } from '../../store/auth.store';
import { TierPillComponent } from '../../shared/Reputation/Tiers/tier-pill';

/**
 * The tags at the top of the scene of a minigame: in the arcade, the streak of the game, what the
 * next capture pays and the record, the last two only with an account. What is projected goes after them, in any mode.
 */
@Component({
  selector: 'app-arcade-pills',
  imports: [TierPillComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-wrap items-center justify-center gap-1.5', 'data-pills': '' },
  template: `
    @if (arcade) {
      <app-tier-pill
        class="absolute left-2.5 top-full z-[8] mt-1.5 md:left-3.5 md:top-1 md:mt-0"
        [boost]="store.boost()"
      />
      <span class="pg-tag pg-gold" data-pill="streak">{{
        'arcade.pillStreak' | translate: { count: store.gameCaptures() }
      }}</span>
      @if (authStore.isLoggedIn()) {
        <span class="pg-tag pg-dk" data-pill="next">
          @if (store.nextReward(); as amount) {
            {{ 'arcade.pillNext' | translate: { amount } }}
          } @else {
            {{ 'arcade.pillCapped' | translate }}
          }
        </span>
      }
      @if (authStore.isLoggedIn() && store.personalBest() !== null) {
        <span class="pg-tag pg-dk" data-pill="record">{{
          'arcade.pillRecord' | translate: { best: store.personalBest()! }
        }}</span>
      }
    }
    <ng-content />
  `,
})
export class ArcadePillsComponent {
  protected readonly arcade = inject(WildEncounter).mode === 'arcade';
  // Only the arcade needs them, so the story mode does not start them for nothing
  protected readonly store = this.arcade ? inject(ArcadeStore) : null!;
  protected readonly authStore = this.arcade ? inject(AuthStore) : null!;
}
