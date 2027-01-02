import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SHINY_GROUPS, ShinyGroup, ShinyUpgrade } from '../models/shiny-shop.model';
import { LanguageService } from '../services/language.service';
import { AmountPipe } from '../shared/AmountPipe/amount.pipe';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { SparkleComponent } from '../shared/Sparkle/sparkle';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { ShinyBuyResult, ShinyShopStore } from '../store/shiny-shop.store';
import { UpgradeDialogComponent } from './upgrade-dialog';
import { upgradeIcon, upgradeText } from './upgrade-texts';

type Filter = ShinyGroup | 'all';

/** The upgrade over the shop, asking to buy it or told as got */
type Open = {
  id: string;
  bought: boolean;
  refusal: Exclude<ShinyBuyResult, 'bought'> | null;
};

/** The shiny token shop: one-of-a-kind upgrades, bought once with shiny tokens */
@Component({
  selector: 'app-shiny-shop',
  templateUrl: './shiny-shop.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    ScreenComponent,
    TranslatePipe,
    AmountPipe,
    SparkleComponent,
    UpgradeDialogComponent,
  ],
})
export class ShinyShopComponent {
  protected readonly store = inject(ShinyShopStore);
  private readonly language = inject(LanguageService);

  protected readonly filters: readonly Filter[] = ['all', ...SHINY_GROUPS];
  protected readonly filter = signal<Filter>('all');
  protected readonly open = signal<Open | null>(null);
  protected readonly buying = signal(false);

  protected readonly cards = computed(() => {
    const filter = this.filter();
    const owned = this.store.owned();
    const tokens = this.store.tokens();
    return (this.store.shop()?.upgrades ?? [])
      .filter(({ group }) => filter === 'all' || group === filter)
      .map((upgrade) => ({
        ...upgrade,
        texts: upgradeText(this.language, upgrade.id),
        icon: upgradeIcon(upgrade.id),
        owned: owned.has(upgrade.id),
        missing: Math.max(0, upgrade.price - tokens),
      }));
  });

  protected readonly openUpgrade = computed(
    (): ShinyUpgrade | null =>
      this.store.shop()?.upgrades.find(({ id }) => id === this.open()?.id) ?? null,
  );

  constructor() {
    // The guard has just asked for it; this covers a retry and a change of account
    if (!this.store.shop()) {
      void this.store.load();
    }
  }

  protected groupKey(filter: Filter) {
    return `shinyGroups.${filter}` as const;
  }

  protected ask(id: string): void {
    this.open.set({ id, bought: false, refusal: null });
  }

  protected async buy(): Promise<void> {
    const asked = this.open();
    if (!asked || this.buying()) {
      return;
    }
    this.buying.set(true);
    const result = await this.store.buy(asked.id);
    this.buying.set(false);
    // Closed meanwhile, there is nothing more to say
    if (this.open() !== asked) {
      return;
    }
    this.open.set(result === 'bought' ? { ...asked, bought: true } : { ...asked, refusal: result });
  }

  protected close(): void {
    this.open.set(null);
  }
}
