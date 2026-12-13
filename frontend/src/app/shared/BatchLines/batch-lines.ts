import { faTrashCan } from '@fortawesome/free-solid-svg-icons/faTrashCan';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { AdminResource } from '../../models/admin.model';
import { LanguageService } from '../../services/language.service';
import { PokemonStore } from '../../store/pokemon.store';
import { IconComponent } from '../Icon/icon';
import { resourceKey, resourceMax, resourceView } from '../resources/resource-view';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/**
 * The lines of a batch of resources, each with its quantity to change or type and a button to take
 * it out. It keeps nothing: every change is told to its parent with the new batch.
 */
@Component({
  selector: 'app-batch-lines',
  templateUrl: './batch-lines.html',
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, IconComponent],
})
export class BatchLinesComponent {
  private readonly languageService = inject(LanguageService);
  private readonly pokemonStore = inject(PokemonStore);

  readonly resources = input.required<readonly AdminResource[]>();
  /** Id of the heading that names the list */
  readonly labelledBy = input.required<string>();
  readonly changed = output<AdminResource[]>();

  protected readonly trash = faTrashCan;
  protected readonly downSteps = [-100, -10];
  protected readonly upSteps = [10, 100];

  protected readonly lines = computed(() =>
    this.resources().map((resource) => ({
      ...resourceView(resource, this.languageService, this.pokemonStore.pokemons())!,
      quantity: resource.quantity,
      max: resourceMax(resource),
    })),
  );

  protected add(key: string, step: number): void {
    this.setQuantity(key, (quantity) => quantity + step);
  }

  protected typeQuantity(key: string, event: Event): void {
    const field = event.target as HTMLInputElement;
    const typed = Number.parseInt(field.value, 10);
    const quantity = this.setQuantity(key, () => (Number.isNaN(typed) ? 1 : typed));
    field.value = String(quantity);
  }

  protected takeOut(key: string): void {
    this.changed.emit(this.resources().filter((resource) => resourceKey(resource) !== key));
  }

  /** A quantity stays between 1 and the most of its resource */
  private setQuantity(key: string, change: (quantity: number) => number): number {
    let result = 1;
    const resources = this.resources().map((resource) => {
      if (resourceKey(resource) !== key) {
        return resource;
      }
      result = Math.min(resourceMax(resource), Math.max(1, change(resource.quantity)));
      return { ...resource, quantity: result };
    });
    this.changed.emit(resources);
    return result;
  }
}
