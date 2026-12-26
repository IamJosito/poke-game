import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { TranslationKey } from '../../i18n/translations';
import { PickaxeId } from '../../models/mine.model';
import { LanguageService } from '../../services/language.service';
import { ConfirmDialogComponent } from '../../shared/ConfirmDialog/confirm-dialog';
import { PickaxeIconComponent } from '../../shared/PickaxeIcon/pickaxe-icon';
import { ToastService } from '../../shared/Toast/toast.service';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { SoundService } from '../../sound/sound.service';
import { AuthStore } from '../../store/auth.store';
import { MineStore } from '../../store/mine.store';
import { WalletStore } from '../../store/wallet.store';
import { WorkshopStore } from '../../store/workshop.store';
import { AmountPipe } from '../../shared/AmountPipe/amount.pipe';

const FAILURES = {
  notEnoughMoney: 'shop.pickaxeNoMoney',
  missingMaterials: 'shop.pickaxeNoMaterials',
  rejected: 'shop.pickaxeRejected',
  priceChanged: 'shop.pickaxePriceChanged',
  failed: 'shop.pickaxeFailed',
} as const;

/**
 * The pickaxes of the mine: each is bought once, with money and materials and after the one
 * before, so they are bought right away instead of going into the cart
 */
@Component({
  selector: 'app-pickaxe-shelf',
  templateUrl: './pickaxe-shelf.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, AmountPipe, PickaxeIconComponent, ConfirmDialogComponent],
  host: { class: 'flex flex-col gap-3' },
})
export class PickaxeShelfComponent {
  protected readonly mine = inject(MineStore);
  protected readonly authStore = inject(AuthStore);
  private readonly wallet = inject(WalletStore);
  private readonly workshop = inject(WorkshopStore);
  private readonly toasts = inject(ToastService);
  private readonly language = inject(LanguageService);
  private readonly sound = inject(SoundService);

  protected readonly busy = signal(false);
  /** The pickaxe whose purchase has to be confirmed */
  protected readonly confirming = signal<PickaxeId | null>(null);

  protected readonly pickaxes = computed(() => {
    const balance = this.wallet.wallet().pokedollars;
    const materials = this.workshop.materials();
    const all = this.mine.pickaxes();
    return all.map((pickaxe, index) => {
      const needs = pickaxe.materials.map(({ itemId, quantity }) => ({
        itemId,
        quantity,
        owned: materials.get(itemId) ?? 0,
        name: `materials.${itemId}` as TranslationKey,
      }));
      const before = all[index - 1];
      return {
        ...pickaxe,
        name: `pickaxes.${pickaxe.id}` as TranslationKey,
        needs,
        /** The pickaxe that has to be bought first */
        after: before && !before.owned ? (`pickaxes.${before.id}` as TranslationKey) : null,
        affordable:
          balance >= pickaxe.price && needs.every(({ owned, quantity }) => owned >= quantity),
        equipped: pickaxe.id === this.mine.equipped(),
      };
    });
  });

  protected readonly asked = computed(
    () => this.pickaxes().find(({ id }) => id === this.confirming()) ?? null,
  );

  constructor() {
    this.mine.show();
    this.workshop.show();
    this.wallet.show();
  }

  protected retry(): void {
    void this.mine.load();
  }

  protected async buy(id: PickaxeId): Promise<void> {
    this.confirming.set(null);
    this.busy.set(true);
    const outcome = await this.mine.buy(id);
    if (outcome === 'bought') {
      this.sound.play('purchase');
      const name = this.language.translate(`pickaxes.${id}`);
      this.toasts.success(this.language.translate('shop.pickaxeBought', { name }));
    } else {
      this.toasts.error(this.language.translate(FAILURES[outcome]));
    }
    this.busy.set(false);
  }

  protected async equip(id: PickaxeId): Promise<void> {
    this.busy.set(true);
    if (!(await this.mine.equip(id))) {
      this.toasts.error(this.language.translate('mine.equipFailed'));
    }
    this.busy.set(false);
  }
}
