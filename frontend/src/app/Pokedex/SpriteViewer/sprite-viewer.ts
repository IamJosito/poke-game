import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import { TranslationKey } from '../../i18n/translations';
import { SpriteGeneration, SpriteSet } from '../../models/pokemon-detail.model';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';

type Gender = 'male' | 'female';

/** Images of a Pokémon across the generations, male or female, normal or shiny */
@Component({
  selector: 'app-sprite-viewer',
  templateUrl: './sprite-viewer.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  // Its two blocks are cells of the grid of the screen: the picture, and the looks at the end
  host: { class: 'contents' },
})
export class SpriteViewerComponent {
  readonly name = input.required<string>();
  readonly sprites = input.required<SpriteSet[]>();
  /** Chance of being female, from 0 to 1; `null` for genderless Pokémon */
  readonly femaleRatio = input.required<number | null>();

  protected readonly generations = computed(() => [
    ...new Set(this.sprites().map((set) => set.generation)),
  ]);
  /** The first set is shown until another one is chosen */
  protected readonly current = linkedSignal<SpriteSet[], SpriteSet | undefined>({
    source: this.sprites,
    computation: (sprites) => sprites[0],
  });
  protected readonly games = computed(() =>
    this.sprites().filter((set) => set.generation === this.current()?.generation),
  );

  /** Pokémon that are always female start as such */
  protected readonly gender = linkedSignal<Gender>(() =>
    this.femaleRatio() === 1 ? 'female' : 'male',
  );
  protected readonly wantsShiny = linkedSignal({ source: this.sprites, computation: () => false });
  /** Not every game has shiny images: the choice is kept for the ones that do */
  protected readonly shiny = computed(() => this.wantsShiny() && !!this.current()?.shiny);

  protected readonly image = computed(() => {
    const set = this.current();
    if (!set) {
      return null;
    }
    const female = this.gender() === 'female';
    if (this.shiny()) {
      return (female ? set.femaleShiny : null) ?? set.shiny;
    }
    return (female ? set.female : null) ?? set.normal;
  });

  /** A female of a species with both genders, shown with the same image as the male */
  protected readonly sameAsMale = computed(() => {
    const set = this.current();
    const ratio = this.femaleRatio();
    return (
      this.gender() === 'female' &&
      ratio !== null &&
      ratio < 1 &&
      !(this.shiny() ? set?.femaleShiny : set?.female)
    );
  });

  protected generationLabel(generation: SpriteGeneration): TranslationKey {
    return `generations.${generation}`;
  }

  protected showGeneration(generation: SpriteGeneration): void {
    this.current.set(this.sprites().find((set) => set.generation === generation));
  }
}
