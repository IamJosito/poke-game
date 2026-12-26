import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  untracked,
  viewChild,
} from '@angular/core';
import { LanguageService } from '../../services/language.service';
import { SessionStorageService } from '../../services/session-storage.service';
import { CaptureStore } from '../../store/capture.store';
import { InventoryStore } from '../../store/inventory.store';
import { PokemonStore } from '../../store/pokemon.store';
import { WalletStore } from '../../store/wallet.store';
import { PgIconComponent } from '../PgIcon/pg-icon';
import { resourceView } from '../resources/resource-view';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';
import { AmountPipe } from '../AmountPipe/amount.pipe';

/**
 * Tells a new trainer what they were given to start with, once: the server gives the starting batch
 * the first time it is asked for the inventory.
 */
@Component({
  selector: 'app-starter-pack',
  templateUrl: './starter-pack.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, AmountPipe, PgIconComponent],
})
export class StarterPackComponent {
  private readonly inventory = inject(InventoryStore);
  private readonly languageService = inject(LanguageService);
  private readonly injector = inject(Injector);

  protected readonly lines = computed(() => {
    const given = this.inventory.starterBatch();
    // The Pokédex and the captures are only asked for when there is a Pokémon to tell about
    const pokemons = given.some(({ pokemonId }) => pokemonId)
      ? untracked(() => this.injector.get(PokemonStore)).pokemons()
      : [];
    return given.map((resource) => ({
      ...resourceView(resource, this.languageService, pokemons)!,
      quantity: resource.quantity,
    }));
  });

  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    const session = inject(SessionStorageService);
    const wallet = inject(WalletStore);

    this.inventory.show();
    // The money and the Pokémon of an account arrive with its inventory: they are asked for again.
    // Those of a visitor are already in this browser
    effect(() => {
      const given = this.inventory.starterBatch();
      untracked(() => {
        if (!session.token()) {
          return;
        }
        if (given.some(({ currency }) => currency)) {
          void wallet.load();
        }
        if (given.some(({ pokemonId }) => pokemonId)) {
          this.injector.get(CaptureStore).reload();
        }
      });
    });
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterRenderEffect(() => {
      const dialog = this.dialog()?.nativeElement;
      if (dialog && !dialog.open) {
        dialog.showModal?.();
      }
    });
  }

  protected close(event?: Event): void {
    event?.preventDefault();
    this.inventory.dismissStarterPack();
  }
}
