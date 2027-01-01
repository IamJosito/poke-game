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
import { globalItemImage } from '../../Mochila/GlobalItems/global-item-image';
import { ItemPictureComponent } from '../../Mochila/ItemPicture/item-picture';
import { LanguageService } from '../../services/language.service';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { GlobalItemStore } from '../../store/global-item.store';
import { WorkshopStore } from '../../store/workshop.store';
import { ballName, ITEM_RECIPES, RECIPES, workshopItemName } from '../workshop-items';

type Section = 'balls' | 'items' | 'all';

const SECTIONS: readonly { id: Section; label: TranslationKey }[] = [
  { id: 'balls', label: 'workshop.sectionBalls' },
  { id: 'items', label: 'workshop.sectionItems' },
  { id: 'all', label: 'workshop.sectionAll' },
];

type BookRecipe = {
  /** The ball or the item it makes */
  id: string;
  name: string;
  image: string | null;
  yield: number;
  /** There is only one of what it makes */
  once: boolean;
  /** Made once and had: nothing is left to put on the table */
  owned: boolean;
  cells: readonly (string | null)[];
  rows: string;
};

/** The unlocked recipes, each of them with a button to put its materials on the table */
@Component({
  selector: 'app-recipe-book',
  templateUrl: './recipe-book.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, ItemPictureComponent],
  host: { class: 'flex min-h-0 flex-col gap-2' },
})
export class RecipeBookComponent {
  /** The ball or the item whose materials have to go on the table */
  readonly fill = output<string>();

  private readonly workshop = inject(WorkshopStore);
  private readonly globals = inject(GlobalItemStore);
  private readonly languageService = inject(LanguageService);

  protected readonly sections = SECTIONS;
  protected readonly section = signal<Section>('balls');

  private readonly balls = computed((): BookRecipe[] => {
    const unlocked = this.workshop.unlocked();
    return RECIPES.filter(({ ball }) => unlocked.has(ball)).map((recipe) => {
      const sprite = BALLS.find(({ name }) => name === recipe.ball);
      return {
        ...this.layout(recipe.grid),
        id: recipe.ball,
        name: ballName(recipe.ball, this.languageService),
        image: sprite ? ballSpriteUrl(sprite) : null,
        yield: recipe.yield,
        once: false,
        owned: false,
      };
    });
  });

  /** Everybody has the recipes of the other items */
  private readonly items = computed((): BookRecipe[] =>
    ITEM_RECIPES.map((recipe) => ({
      ...this.layout(recipe.grid),
      id: recipe.item,
      name: this.languageService.translate(`globalItemNames.${recipe.item}`),
      image: globalItemImage(recipe.item),
      yield: recipe.yield,
      once: true,
      owned: this.globals.owned().has(recipe.item),
    })),
  );

  protected readonly recipes = computed(() => {
    const section = this.section();
    return [
      ...(section === 'items' ? [] : this.balls()),
      ...(section === 'balls' ? [] : this.items()),
    ];
  });

  constructor() {
    this.globals.show();
  }

  private layout(grid: readonly (string | null)[]): Pick<BookRecipe, 'cells' | 'rows'> {
    const names = grid.map((id) => (id && workshopItemName(id, this.languageService)) ?? '—');
    return {
      cells: grid,
      rows: [0, 3, 6].map((start) => names.slice(start, start + 3).join(', ')).join('; '),
    };
  }
}
