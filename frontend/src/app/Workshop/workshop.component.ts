import { faBook } from '@fortawesome/free-solid-svg-icons/faBook';
import { faArrowRight } from '@fortawesome/free-solid-svg-icons/faArrowRight';
import { IconComponent } from '../shared/Icon/icon';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ballSpriteUrl, BALLS } from '../Minigames/CircleCatch/balls/ball-catalog';
import { ITEM_MAX } from '../models/inventory.model';
import { LanguageService } from '../services/language.service';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { ItemRowComponent } from '../shared/ItemRow/item-row';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { ToastService } from '../shared/Toast/toast.service';
import { TooltipDirective } from '../shared/Tooltip/tooltip';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { SoundEffect } from '../sound/sound-effects';
import { SoundService } from '../sound/sound.service';
import { AuthStore } from '../store/auth.store';
import { InventoryStore } from '../store/inventory.store';
import { WorkshopStore } from '../store/workshop.store';
import { ItemPictureComponent } from '../Mochila/ItemPicture/item-picture';
import {
  clearSlot,
  craftsOf,
  EMPTY_TABLE,
  fillRecipe,
  fitTable,
  placedUnits,
  placeUnit,
  recipeFor,
  spendTable,
  Table,
} from './crafting-table';
import { MaterialPickerComponent } from './MaterialPicker/material-picker';
import { RecipeBookComponent } from './RecipeBook/recipe-book';
import { reportUnlock } from './unlock-recipe';
import { ThrowShelfComponent } from './ThrowShelf/throw-shelf';
import { SegmentedControlComponent } from '../shared/SegmentedControl/segmented-control';
import { WorkshopSheetComponent } from './WorkshopSheet/workshop-sheet';
import {
  ballName,
  ballOfRecipe,
  MATERIALS,
  RECIPES,
  recipeItemId,
  workshopItemName,
} from './workshop-items';

/** A new result sounds right after what led to it */
const RESULT_DELAY = 0.08;
/** A batch is heard craft by craft, up to this many */
const MAX_BLOWS = 6;
const BLOW_SECONDS = 0.2;

/**
 * The Workshop: a 3x3 crafting table with its result, and the materials and recipe items of the
 * account. A material is dragged onto a slot, or chosen and then placed by pressing slots, one unit
 * each time. On phones there is no list: pressing a slot opens a picker, and the recipe book is a
 * sheet of its own. What is on the table is only taken off the list shown, so leaving the screen
 * gives it back.
 */
@Component({
  selector: 'app-workshop',
  templateUrl: './workshop.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IconComponent,
    TranslatePipe,
    ScreenComponent,
    ItemRowComponent,
    ItemPictureComponent,
    TooltipDirective,
    MaterialPickerComponent,
    RecipeBookComponent,
    WorkshopSheetComponent,
    ThrowShelfComponent,
    SegmentedControlComponent,
  ],
})
export class WorkshopComponent {
  protected readonly icons = { book: faBook, makes: faArrowRight };
  protected readonly workshop = inject(WorkshopStore);
  protected readonly authStore = inject(AuthStore);
  private readonly inventory = inject(InventoryStore);
  private readonly toasts = inject(ToastService);
  private readonly languageService = inject(LanguageService);
  private readonly sound = inject(SoundService);
  private readonly isPhone = inject(PHONE_SCREEN);

  protected readonly max = ITEM_MAX;
  protected readonly tab = signal<'table' | 'throws'>('table');
  protected readonly tabs = computed(() => [
    { id: 'table', label: this.languageService.translate('workshop.table') },
    { id: 'throws', label: this.languageService.translate('effects.throwsTab') },
  ]);
  /** What was put on the table, which may be more than there is after a change elsewhere */
  private readonly placed = signal<Table>(EMPTY_TABLE);
  protected readonly table = computed(() => fitTable(this.placed(), this.workshop.materials()));
  protected readonly empty = computed(() => this.table().every((slot) => !slot));
  /** The material that pressing a slot places */
  protected readonly chosen = signal<string | null>(null);
  private dragged: string | null = null;
  /** While the server crafts or unlocks */
  protected readonly busy = signal(false);
  /** The recipe book of phones is open */
  protected readonly bookOpen = signal(false);
  /** Slot the material picker of phones is open for */
  private readonly picking = signal<number | null>(null);

  protected readonly slots = computed(() =>
    this.table().map((slot, index) => ({
      index,
      row: Math.floor(index / 3) + 1,
      column: (index % 3) + 1,
      item: slot && { id: slot.itemId, name: this.nameOf(slot.itemId), count: slot.quantity },
    })),
  );

  /** Every material there is some of, with the units not on the table */
  protected readonly materials = computed(() => {
    const owned = this.workshop.materials();
    const table = this.table();
    return MATERIALS.filter((id) => owned.has(id)).map((id) => ({
      id,
      name: this.nameOf(id),
      left: owned.get(id)! - placedUnits(table, id),
    }));
  });

  protected readonly recipeItems = computed(() => {
    const owned = this.workshop.recipeItems();
    const unlocked = this.workshop.unlocked();
    return RECIPES.filter(({ ball }) => owned.has(recipeItemId(ball))).map(({ ball }) => {
      const id = recipeItemId(ball);
      return {
        id,
        ball,
        name: this.nameOf(id),
        quantity: owned.get(id)!,
        unlocked: unlocked.has(ball),
      };
    });
  });

  /** The slot the picker is open for */
  protected readonly picked = computed(() => {
    const index = this.picking();
    return index === null ? null : this.slots()[index];
  });

  /** The materials last used that there still are */
  protected readonly recent = computed(() => {
    const materials = this.materials();
    return this.workshop.recent().flatMap((id) => materials.filter((item) => item.id === id));
  });

  protected readonly unusedRecipes = computed(() =>
    this.recipeItems().filter((recipe) => !recipe.unlocked),
  );

  /** What the table makes, `null` when it makes nothing or its recipe is locked */
  protected readonly result = computed(() => {
    const recipe = recipeFor(this.table(), RECIPES, this.workshop.unlocked());
    const ball = recipe && BALLS.find(({ name }) => name === recipe.ball);
    if (!recipe || !ball) {
      return null;
    }
    const units = craftsOf(this.table()) * recipe.yield;
    const owned = this.inventory.balls().get(recipe.ball) ?? 0;
    return {
      ball: recipe.ball,
      name: ballName(recipe.ball, this.languageService),
      image: ballSpriteUrl(ball),
      units,
      owned,
      tooMany: owned + units > ITEM_MAX,
    };
  });

  /** Why the craft button is locked, when the balls would not fit */
  protected readonly limitText = computed(() => {
    const result = this.result();
    return result?.tooMany
      ? this.languageService.translate('workshop.tooMany', { max: ITEM_MAX, count: result.owned })
      : '';
  });

  constructor() {
    this.workshop.show();
    this.inventory.show();
  }

  protected choose(id: string): void {
    this.chosen.update((chosen) => (chosen === id ? null : id));
  }

  protected closePicker(): void {
    this.picking.set(null);
  }

  protected press(index: number): void {
    if (this.isPhone()) {
      this.picking.set(index);
      return;
    }
    const chosen = this.chosen();
    if (chosen) {
      this.place(index, chosen);
    }
  }

  protected startDrag(event: DragEvent, id: string): void {
    this.dragged = id;
    // Some browsers only drag what carries data
    event.dataTransfer?.setData('text/plain', id);
  }

  protected endDrag(): void {
    this.dragged = null;
  }

  protected dragOver(event: Event): void {
    if (this.dragged) {
      event.preventDefault();
    }
  }

  protected dropOn(event: Event, index: number): void {
    event.preventDefault();
    if (this.dragged) {
      this.place(index, this.dragged);
      this.dragged = null;
    }
  }

  protected remove(index: number): void {
    if (!this.busy() && this.table()[index]) {
      this.setTable(clearSlot(this.table(), index), 'withdraw');
    }
  }

  protected clear(): void {
    this.setTable(EMPTY_TABLE, 'withdraw');
  }

  /** «Place materials» of the recipe book: one more unit of the recipe each time */
  protected fill(ball: string): void {
    const recipe = RECIPES.find((known) => known.ball === ball);
    if (!recipe || this.busy()) {
      return;
    }
    const table = fillRecipe(this.table(), recipe.grid, this.workshop.materials());
    if (!table) {
      this.sound.play('wrong');
      return;
    }
    this.setTable(table, 'fill');
    this.workshop.use(recipe.grid.filter((id) => id !== null));
  }

  protected async craft(): Promise<void> {
    const result = this.result();
    if (this.busy()) {
      return;
    }
    if (!result || result.tooMany) {
      this.sound.play('wrong');
      return;
    }
    this.busy.set(true);
    const table = this.table();
    const outcome = await this.workshop.craft(table);
    if (outcome.status === 'crafted') {
      this.placed.set(spendTable(table, outcome.crafted.crafts));
      this.playCraft(outcome.crafted.crafts);
      this.toasts.success(
        this.languageService.translate('workshop.crafted', {
          count: outcome.crafted.units,
          name: result.name,
        }),
      );
    } else if (outcome.status === 'itemLimit') {
      this.sound.play('wrong');
      this.toasts.error(
        this.languageService.translate('workshop.tooMany', { max: ITEM_MAX, count: result.owned }),
      );
    } else {
      this.sound.play('wrong');
      this.toasts.error(
        this.languageService.translate(
          outcome.status === 'noRecipe' ? 'workshop.noRecipe' : 'workshop.craftFailed',
        ),
      );
    }
    // Whatever happened, the server knows best what there is now
    await Promise.all([this.workshop.load(), this.inventory.load()]);
    this.busy.set(false);
  }

  protected async useRecipe(itemId: string): Promise<void> {
    const ball = ballOfRecipe(itemId);
    if (!ball || this.busy()) {
      return;
    }
    this.busy.set(true);
    reportUnlock(await this.workshop.unlock(ball), ball, this.toasts, this.languageService);
    this.busy.set(false);
  }

  protected retry(): void {
    void this.workshop.load();
  }

  protected place(index: number, id: string): void {
    const left = (this.workshop.materials().get(id) ?? 0) - placedUnits(this.table(), id);
    if (!this.busy() && left > 0) {
      const slot = this.table()[index];
      const effect = slot && slot.itemId !== id ? 'replace' : 'place';
      this.setTable(placeUnit(this.table(), index, id), effect);
      this.workshop.use([id]);
    }
  }

  /** Changes the table with its sound, and another one when it starts to make something */
  private setTable(table: Table, effect: SoundEffect): void {
    const before = this.result()?.ball;
    this.placed.set(table);
    this.sound.play(effect);
    const after = this.result()?.ball;
    if (after && after !== before) {
      this.sound.play('result', 0, RESULT_DELAY);
    }
  }

  private playCraft(crafts: number): void {
    const blows = Math.min(crafts, MAX_BLOWS);
    for (let blow = 0; blow < blows; blow++) {
      this.sound.play('craft', 0, blow * BLOW_SECONDS);
    }
    if (crafts > 1) {
      this.sound.play('craftDone', 0, blows * BLOW_SECONDS);
    }
  }

  private nameOf(id: string): string {
    return workshopItemName(id, this.languageService) ?? id;
  }
}
