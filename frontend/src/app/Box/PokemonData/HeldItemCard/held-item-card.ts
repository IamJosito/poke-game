import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { TranslationKey } from '../../../i18n/translations';
import { PokemonCopy } from '../../../models/capture.model';
import { LanguageService } from '../../../services/language.service';
import { HeldItemIconComponent } from '../../../shared/HeldItems/held-item-icon';
import { HeldItemNames } from '../../../shared/HeldItems/held-item-names';
import { PgIconComponent } from '../../../shared/PgIcon/pg-icon';
import { ToastService } from '../../../shared/Toast/toast.service';
import { TranslatePipe } from '../../../shared/TranslatePipe/translate.pipe';
import { HeldItemStore } from '../../../store/held-item.store';
import { ItemPickerComponent } from '../ItemPicker/item-picker';

/** What a Pokémon holds in its battles, to choose it, change it or take it off */
@Component({
  selector: 'app-held-item-card',
  templateUrl: './held-item-card.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HeldItemIconComponent, ItemPickerComponent, PgIconComponent, TranslatePipe],
  host: { class: 'pg-card flex shrink-0 flex-col gap-2.5', 'data-testid': 'held-item' },
})
export class HeldItemCardComponent {
  protected readonly store = inject(HeldItemStore);
  protected readonly names = inject(HeldItemNames);
  private readonly language = inject(LanguageService);
  private readonly toasts = inject(ToastService);

  readonly copy = input.required<PokemonCopy>();

  protected readonly choosing = signal(false);

  constructor() {
    this.store.show();
  }

  protected equipped(itemId: string): void {
    this.choosing.set(false);
    this.say('heldItems.given', itemId);
  }

  protected async takeOff(itemId: string): Promise<void> {
    const error = await this.store.hold(this.copy(), null);
    if (error) {
      this.toasts.error(this.language.translate(error));
    } else {
      this.say('heldItems.taken', itemId);
    }
  }

  private say(key: TranslationKey, itemId: string): void {
    const params = { name: this.names.pokemon(this.copy()), item: this.names.item(itemId) };
    this.toasts.success(this.language.translate(key, params));
  }
}
