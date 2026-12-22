import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { Notice } from '../../../models/notice.model';
import { LanguageService } from '../../../services/language.service';
import { PokemonStore } from '../../../store/pokemon.store';
import { ResourceRef, resourceView, ResourceView } from '../../resources/resource-view';
import { PgIconComponent } from '../../PgIcon/pg-icon';
import { TranslatePipe } from '../../TranslatePipe/translate.pipe';
import { AmountPipe } from '../../AmountPipe/amount.pipe';

/** One line of the gift: an item, a currency or a Pokémon, with how many came */
export type GiftLine = ResourceView & { quantity: number };

/** Modal with everything an admin gave the account, every pending gift together */
@Component({
  selector: 'app-gift-notice',
  templateUrl: './gift-notice.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, AmountPipe, PgIconComponent],
})
export class GiftNoticeComponent {
  private readonly languageService = inject(LanguageService);
  private readonly pokemonStore = inject(PokemonStore);

  readonly notices = input.required<readonly Notice[]>();
  readonly closed = output<void>();

  /** The same thing given twice shows once, with both amounts added up */
  protected readonly lines = computed((): GiftLine[] => {
    const lines = new Map<string, GiftLine>();
    const resources = this.notices().flatMap(
      (notice): (ResourceRef & { quantity?: number | null })[] => notice.resources ?? [notice],
    );
    for (const resource of resources) {
      const view = resourceView(resource, this.languageService, this.pokemonStore.pokemons());
      if (view) {
        const quantity = (resource.quantity ?? 1) + (lines.get(view.key)?.quantity ?? 0);
        lines.set(view.key, { ...view, quantity });
      }
    }
    return [...lines.values()];
  });

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  /** Escape closes it too, as reading it is all there is to do */
  protected close(event?: Event): void {
    event?.preventDefault();
    this.closed.emit();
  }
}
