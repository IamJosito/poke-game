import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ballSpriteUrl, BALLS } from '../Minigames/CircleCatch/balls/ball-catalog';
import { ITEM_MAX } from '../models/inventory.model';
import { LanguageService } from '../services/language.service';
import { ItemRowComponent } from '../shared/ItemRow/item-row';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { ToastService } from '../shared/Toast/toast.service';
import { TooltipDirective } from '../shared/Tooltip/tooltip';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { AuthStore } from '../store/auth.store';
import { InventoryStore } from '../store/inventory.store';
import { WorkshopStore } from '../store/workshop.store';
import { ItemPictureComponent } from '../Mochila/ItemPicture/item-picture';
import {
  clearSlot,
  craftsOf,
  EMPTY_TABLE,
  fitTable,
  placedUnits,
  placeUnit,
  recipeFor,
  spendTable,
  Table,
} from './crafting-table';
import { reportUnlock } from './unlock-recipe';
import {
  ballName,
  ballOfRecipe,
  MATERIALS,
  RECIPES,
  recipeItemId,
  workshopItemName,
} from './workshop-items';

/**
 * The Workshop: a 3x3 crafting table with its result, and the materials and recipe items of the
 * account. A material is dragged onto a slot, or chosen and then placed by pressing slots, one unit
 * each time. What is on the table is only taken off the list shown, so leaving the screen gives it
 * back.
 */
@Component({
  selector: 'app-workshop',
  templateUrl: './workshop.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    ScreenComponent,
    ItemRowComponent,
    ItemPictureComponent,
    TooltipDirective,
  ],
})
export class WorkshopComponent {
  protected readonly workshop = inject(WorkshopStore);
  protected readonly authStore = inject(AuthStore);
  private readonly inventory = inject(InventoryStore);
  private readonly toasts = inject(ToastService);
  private readonly languageService = inject(LanguageService);

  protected readonly max = ITEM_MAX;
  /** What was put on the table, which may be more than there is after a change elsewhere */
  private readonly placed = signal<Table>(EMPTY_TABLE);
  protected readonly table = computed(() => fitTable(this.placed(), this.workshop.materials()));
  protected readonly empty = computed(() => this.table().every((slot) => !slot));
  /** The material that pressing a slot places */
  protected readonly chosen = signal<string | null>(null);
  private dragged: string | null = null;
  /** While the server crafts or unlocks */
  protected readonly busy = signal(false);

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

  protected press(index: number): void {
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
    if (!this.busy()) {
      this.placed.set(clearSlot(this.table(), index));
    }
  }

  protected clear(): void {
    this.placed.set(EMPTY_TABLE);
  }

  protected async craft(): Promise<void> {
    const result = this.result();
    if (!result || result.tooMany || this.busy()) {
      return;
    }
    this.busy.set(true);
    const table = this.table();
    const outcome = await this.workshop.craft(table);
    if (outcome.status === 'crafted') {
      this.placed.set(spendTable(table, outcome.crafted.crafts));
      this.toasts.success(
        this.languageService.translate('workshop.crafted', {
          count: outcome.crafted.units,
          name: result.name,
        }),
      );
    } else if (outcome.status === 'itemLimit') {
      this.toasts.error(
        this.languageService.translate('workshop.tooMany', { max: ITEM_MAX, count: result.owned }),
      );
    } else {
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

  private place(index: number, id: string): void {
    const left = (this.workshop.materials().get(id) ?? 0) - placedUnits(this.table(), id);
    if (!this.busy() && left > 0) {
      this.placed.set(placeUnit(this.table(), index, id));
    }
  }

  private nameOf(id: string): string {
    return workshopItemName(id, this.languageService) ?? id;
  }
}
