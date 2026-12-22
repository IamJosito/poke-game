import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import type { TranslationKey } from '../../i18n/translations';
import { ballSpriteUrl, BALLS } from '../../Minigames/CircleCatch/balls/ball-catalog';
import { ItemPictureComponent } from '../../Mochila/ItemPicture/item-picture';
import { LanguageService } from '../../services/language.service';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { WorkshopStore } from '../../store/workshop.store';
import { ballName, RECIPES, workshopItemName } from '../workshop-items';

/** There are only recipes of balls for now; `items` is for what comes later */
type Section = 'balls' | 'items' | 'all';

const SECTIONS: readonly { id: Section; label: TranslationKey }[] = [
  { id: 'balls', label: 'workshop.sectionBalls' },
  { id: 'items', label: 'workshop.sectionItems' },
  { id: 'all', label: 'workshop.sectionAll' },
];

/** The unlocked recipes, each of them with a button to put its materials on the table */
@Component({
  selector: 'app-recipe-book',
  templateUrl: './recipe-book.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, ItemPictureComponent],
  host: { class: 'flex min-h-0 flex-col gap-2' },
})
export class RecipeBookComponent {
  /** The ball whose materials have to go on the table */
  readonly fill = output<string>();

  private readonly workshop = inject(WorkshopStore);
  private readonly languageService = inject(LanguageService);

  protected readonly sections = SECTIONS;
  protected readonly section = signal<Section>('balls');

  protected readonly recipes = computed(() => {
    const unlocked = this.workshop.unlocked();
    return RECIPES.filter(({ ball }) => unlocked.has(ball)).map((recipe) => {
      const { ball, grid } = recipe;
      const names = grid.map((id) => (id && workshopItemName(id, this.languageService)) ?? '—');
      const sprite = BALLS.find(({ name }) => name === ball);
      return {
        ball,
        name: ballName(ball, this.languageService),
        image: sprite ? ballSpriteUrl(sprite) : null,
        yield: recipe.yield,
        cells: grid,
        rows: [0, 3, 6].map((start) => names.slice(start, start + 3).join(', ')).join('; '),
      };
    });
  });
}
