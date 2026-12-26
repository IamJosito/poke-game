import { ChangeDetectionStrategy, Component, input, ViewEncapsulation } from '@angular/core';
import { HeldItemIconComponent } from '../shared/HeldItems/held-item-icon';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';

/** An item being announced: `holder` and `name` are as they are shown */
export type ItemBanner = { id: number; item: string; name: string; holder: string };

/** The card that slides in from the left when the item of a Pokémon goes off */
@Component({
  selector: 'app-item-banner',
  template: `
    <span class="ic"><app-held-item-icon [id]="banner().item" [size]="phone() ? 44 : 54" /></span>
    <div>
      <p class="pk">{{ 'battle.itemOf' | translate: { name: banner().holder } }}</p>
      <b>{{ banner().name }}</b>
    </div>
  `,
  styleUrl: './item-banner.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HeldItemIconComponent, TranslatePipe],
  host: { class: 'ob-ban', role: 'status' },
})
export class ItemBannerComponent {
  readonly banner = input.required<ItemBanner>();
  readonly phone = input(false);
}
