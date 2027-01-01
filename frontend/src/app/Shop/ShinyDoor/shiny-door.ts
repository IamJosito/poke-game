import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AmountPipe } from '../../shared/AmountPipe/amount.pipe';
import { SparkleComponent } from '../../shared/Sparkle/sparkle';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { ShinyShopStore } from '../../store/shiny-shop.store';

/** The strange door of the Shop, to the shiny token shop, there from the first token */
@Component({
  selector: 'app-shiny-door',
  template: `@if (store.open()) {
    <a
      class="pg-panel pg-shiny flex h-[76px] items-center gap-2.5 !border-[#9a7cf0] !px-3.5 !py-0"
      routerLink="/shop/tokens"
      data-shiny-door
    >
      <svg viewBox="0 0 48 56" width="40" height="48" aria-hidden="true" class="shrink-0">
        <path d="M6 54V22a18 18 0 0 1 36 0v32z" fill="#2a1b57" stroke="#b79cff" stroke-width="3" />
        <path d="M24 16l3 9 9 3-9 3-3 9-3-9-9-3 9-3z" fill="#e5d9ff" />
      </svg>
      <span class="min-w-0 flex-1 leading-[1.2]">
        <b class="block text-[17px]">{{ 'shinyShop.doorTitle' | translate }}</b>
        <span class="text-sm text-[#d9ccff]">{{ 'shinyShop.doorText' | translate }}</span>
      </span>
      <span class="pg-tag pg-vi tabular-nums">
        <app-sparkle />
        <span class="sr-only">{{ 'shinyShop.tokens' | translate: { count: store.tokens() } }}</span>
        <span aria-hidden="true" data-door-tokens>{{ store.tokens() | amount }}</span>
      </span>
    </a>
  }`,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslatePipe, AmountPipe, SparkleComponent],
  host: { class: 'block shrink-0 empty:hidden' },
})
export class ShinyDoorComponent {
  protected readonly store = inject(ShinyShopStore);

  constructor() {
    void this.store.load();
  }
}
