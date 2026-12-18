import { faTrashCan } from '@fortawesome/free-solid-svg-icons/faTrashCan';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { AdminResource } from '../../models/admin.model';
import { LanguageService } from '../../services/language.service';
import { PokemonStore } from '../../store/pokemon.store';
import { IconComponent } from '../Icon/icon';
import {
  joinResources,
  LEVEL_MAX,
  LEVEL_MIN,
  PICKED_LEVEL,
  resourceKey,
  resourceMax,
  resourceView,
} from '../resources/resource-view';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/**
 * The lines of a batch of resources, each with its quantity to change or type and a button to take
 * it out; the Pokémon also with their level, which can be set for all at once. It keeps nothing: every change is told to its parent with the new batch.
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
  /** A batch that takes things away has no levels */
  readonly levels = input(true);
  readonly changed = output<AdminResource[]>();

  protected readonly trash = faTrashCan;
  protected readonly downSteps = [-100, -10];
  protected readonly upSteps = [10, 100];
  protected readonly levelMin = LEVEL_MIN;
  protected readonly levelMax = LEVEL_MAX;

  protected readonly lines = computed(() =>
    this.resources().map((resource) => ({
      // The level has its own field, so the name goes without it
      ...resourceView(
        { ...resource, level: null },
        this.languageService,
        this.pokemonStore.pokemons(),
      )!,
      key: resourceKey(resource),
      level: this.levels() && resource.pokemonId ? (resource.level ?? PICKED_LEVEL) : null,
      quantity: resource.quantity,
      max: resourceMax(resource),
    })),
  );
  protected readonly severalLevels = computed(
    () => this.lines().filter(({ level }) => level !== null).length > 1,
  );

  protected typeLevel(key: string, event: Event): void {
    this.setLevel(event, (resource) => resourceKey(resource) === key);
  }

  protected typeLevelOfAll(event: Event): void {
    this.setLevel(event, () => true);
  }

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

  /** A level stays between its limits; the lines left alike become one */
  private setLevel(event: Event, applies: (resource: AdminResource) => boolean): void {
    const field = event.target as HTMLInputElement;
    const typed = Number.parseInt(field.value, 10);
    if (Number.isNaN(typed)) {
      return;
    }
    const level = Math.min(LEVEL_MAX, Math.max(LEVEL_MIN, typed));
    field.value = String(level);
    this.changed.emit(
      joinResources(
        this.resources().map((resource) =>
          resource.pokemonId && applies(resource) ? { ...resource, level } : resource,
        ),
      ),
    );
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
