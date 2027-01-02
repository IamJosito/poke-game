import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { WeeklyMissionId } from '../models/shiny-shop.model';
import { AmountPipe } from '../shared/AmountPipe/amount.pipe';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { SparkleComponent } from '../shared/Sparkle/sparkle';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { ShinyShopStore } from '../store/shiny-shop.store';

/** The other ways of getting tokens, as the screen lists them: what, how many and how often */
const SOURCES = [
  { what: 'shiny', amount: 'one', often: 'always' },
  { what: 'tournament', amount: 'one', often: 'weekly' },
  { what: 'medals', amount: 'perMedal', often: 'once' },
  { what: 'hardMedals', amount: 'twoPerMedal', often: 'once' },
  { what: 'champion', amount: 'fiveEach', often: 'once' },
  { what: 'species', amount: 'threeUpTo', often: 'once' },
  { what: 'reputation', amount: 'inTotal', often: 'once' },
] as const;

type Source = (typeof SOURCES)[number]['what' | 'amount' | 'often'];

/** How to get shiny tokens: the missions of the week with how far they are, and the other sources */
@Component({
  selector: 'app-earn-tokens',
  templateUrl: './earn-tokens.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ScreenComponent, TranslatePipe, AmountPipe, SparkleComponent],
})
export class EarnTokensComponent {
  protected readonly store = inject(ShinyShopStore);
  protected readonly sources = SOURCES;

  constructor() {
    // Every visit, as the missions move with the game
    void this.store.loadMissions();
  }

  protected key<K extends WeeklyMissionId | Source>(id: K) {
    return `shinyEarn.${id}` as const;
  }

  protected width(progress: number, goal: number): number {
    return Math.floor((progress * 100) / goal);
  }
}
