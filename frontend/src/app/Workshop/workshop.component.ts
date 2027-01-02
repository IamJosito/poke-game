import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { ballSpriteUrl, BALLS } from '../Minigames/CircleCatch/balls/ball-catalog';
import { ITEM_MAX } from '../models/inventory.model';
import { LanguageService } from '../services/language.service';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { ToastService } from '../shared/Toast/toast.service';
import { TooltipDirective } from '../shared/Tooltip/tooltip';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { SoundEffect } from '../sound/sound-effects';
import { SoundService } from '../sound/sound.service';
import { AuthStore } from '../store/auth.store';
import { GlobalItemStore } from '../store/global-item.store';
import { InventoryStore } from '../store/inventory.store';
import { WorkshopStore } from '../store/workshop.store';
import { globalItemImage } from '../Mochila/OtherItems/global-item-image';
import { ItemPictureComponent } from '../Mochila/ItemPicture/item-picture';
import {
  clearSlot,
  craftsOf,
  EMPTY_TABLE,
  fillRecipe,
  fitTable,
  matches,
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
  ITEM_RECIPES,
  MATERIALS,
  RECIPES,
  recipeItemId,
  workshopItemName,
} from './workshop-items';
import { pagePoint } from '../shared/page-zoom';

/** A material under the pointer, in window coordinates */
type Drag = {
  id: string;
  startX: number;
  startY: number;
  x: number;
  y: number;
  active: boolean;
};

/** How far the pointer has to travel before a press becomes a drag */
const DRAG_THRESHOLD_PX = 6;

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
 * gives it back. Besides balls it makes the global items, once each.
 */
@Component({
  selector: 'app-workshop',
  templateUrl: './workshop.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PgIconComponent,
    TranslatePipe,
    ScreenComponent,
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
  protected readonly workshop = inject(WorkshopStore);
  protected readonly authStore = inject(AuthStore);
  private readonly inventory = inject(InventoryStore);
  private readonly globals = inject(GlobalItemStore);
  private readonly toasts = inject(ToastService);
  private readonly languageService = inject(LanguageService);
  private readonly sound = inject(SoundService);
  private readonly isPhone = inject(PHONE_SCREEN);
  private readonly document = inject(DOCUMENT);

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
  /** The material that follows the pointer, once it has moved enough not to be a click */
  protected readonly drag = signal<Drag | null>(null);
  /** The slot under it */
  protected readonly dropSlot = signal<number | null>(null);
  /** A drag can end with a click on the material it started from, which must not choose it */
  private afterDrag = false;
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

  /** What the table makes, `null` when it makes nothing or its recipe is locked */
  protected readonly result = computed(() => {
    const table = this.table();
    const recipe = recipeFor(table, RECIPES, this.workshop.unlocked());
    const ball = recipe && BALLS.find(({ name }) => name === recipe.ball);
    if (recipe && ball) {
      const units = craftsOf(table) * recipe.yield;
      const owned = this.inventory.balls().get(recipe.ball) ?? 0;
      return {
        id: recipe.ball,
        name: ballName(recipe.ball, this.languageService),
        image: ballSpriteUrl(ball),
        units,
        owned,
        once: false,
        blocked: owned + units > ITEM_MAX,
      };
    }
    const item = ITEM_RECIPES.find(({ grid }) => matches(table, grid));
    if (!item) {
      return null;
    }
    const owned = this.globals.owned().has(item.item);
    return {
      id: item.item,
      name: this.languageService.translate(`globalItemNames.${item.item}`),
      image: globalItemImage(item.item),
      units: item.yield,
      owned: owned ? 1 : 0,
      once: true,
      blocked: owned,
    };
  });

  /** Why the craft button is locked: the balls would not fit, or the item is already had */
  protected readonly limitText = computed(() => {
    const result = this.result();
    return result?.blocked ? this.blockedText(result.once, result.owned) : '';
  });

  constructor() {
    this.workshop.show();
    this.inventory.show();
    this.globals.show();
    inject(DestroyRef).onDestroy(this.endDrag);
  }

  protected choose(id: string, event?: MouseEvent): void {
    // `detail` is 0 for the keyboard, which never drags
    if (this.afterDrag && event && event.detail > 0) {
      this.afterDrag = false;
      return;
    }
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

  /**
   * A press on a material, which becomes a drag once the pointer moves. Not the drag of the browser,
   * which carries the picture of the whole card and has its own cursors. A finger scrolls instead
   */
  protected startDrag(event: PointerEvent, id: string): void {
    this.afterDrag = false;
    if (event.button > 0 || event.pointerType === 'touch' || this.busy()) {
      return;
    }
    const { x, y } = pagePoint(event);
    this.drag.set({ id, startX: x, startY: y, x, y, active: false });
    this.document.addEventListener('pointermove', this.onPointerMove);
    this.document.addEventListener('pointerup', this.onPointerUp);
    this.document.addEventListener('pointercancel', this.endDrag);
  }

  private readonly onPointerMove = (event: PointerEvent): void => {
    const drag = this.drag()!;
    const { x, y } = pagePoint(event);
    if (!drag.active && Math.hypot(x - drag.startX, y - drag.startY) < DRAG_THRESHOLD_PX) {
      return;
    }
    this.document.body.classList.add('pg-dragging');
    this.drag.set({ ...drag, x, y, active: true });
    const slot = this.document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>('[data-slot]');
    this.dropSlot.set(slot ? Number(slot.dataset['slot']) : null);
  };

  private readonly onPointerUp = (): void => {
    const drag = this.drag();
    const slot = this.dropSlot();
    this.endDrag();
    this.afterDrag = !!drag?.active;
    if (drag?.active && slot !== null) {
      this.place(slot, drag.id);
    }
  };

  private readonly endDrag = (): void => {
    this.document.removeEventListener('pointermove', this.onPointerMove);
    this.document.removeEventListener('pointerup', this.onPointerUp);
    this.document.removeEventListener('pointercancel', this.endDrag);
    this.document.body.classList.remove('pg-dragging');
    this.drag.set(null);
    this.dropSlot.set(null);
  };

  protected remove(index: number): void {
    if (!this.busy() && this.table()[index]) {
      this.setTable(clearSlot(this.table(), index), 'withdraw');
    }
  }

  protected clear(): void {
    this.setTable(EMPTY_TABLE, 'withdraw');
  }

  /** «Place materials» of the recipe book: one more unit of the recipe each time */
  protected fill(id: string): void {
    const recipe =
      RECIPES.find(({ ball }) => ball === id) ?? ITEM_RECIPES.find(({ item }) => item === id);
    if (!recipe || this.busy()) {
      return;
    }
    const table = fillRecipe(this.table(), recipe.grid, this.workshop.materials());
    if (!table) {
      this.sound.play('wrong');
      return;
    }
    this.setTable(table, 'fill');
    this.workshop.use(recipe.grid.filter((material) => material !== null));
  }

  protected async craft(): Promise<void> {
    const result = this.result();
    if (this.busy()) {
      return;
    }
    if (!result || result.blocked) {
      this.sound.play('wrong');
      return;
    }
    this.busy.set(true);
    const table = this.table();
    const outcome = await this.workshop.craft(table);
    if (outcome.status === 'crafted') {
      this.placed.set(spendTable(table, outcome.crafted.crafts));
      this.playCraft(outcome.crafted.crafts);
      const message = this.languageService.translate('workshop.crafted', {
        count: outcome.crafted.units,
        name: result.name,
      });
      const { free } = outcome.crafted;
      this.toasts.success(
        free
          ? this.languageService.translate('workshop.craftedFree', { message, count: free })
          : message,
      );
    } else if (outcome.status === 'itemLimit') {
      this.sound.play('wrong');
      this.toasts.error(this.blockedText(result.once, result.once ? 1 : result.owned));
    } else {
      this.sound.play('wrong');
      this.toasts.error(
        this.languageService.translate(
          outcome.status === 'noRecipe' ? 'workshop.noRecipe' : 'workshop.craftFailed',
        ),
      );
    }
    // Whatever happened, the server knows best what there is now
    await Promise.all([this.workshop.load(), this.inventory.load(), this.globals.load()]);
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
    const before = this.result()?.id;
    this.placed.set(table);
    this.sound.play(effect);
    const after = this.result()?.id;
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

  private blockedText(once: boolean, owned: number): string {
    return once
      ? this.languageService.translate('workshop.owned')
      : this.languageService.translate('workshop.tooMany', { max: ITEM_MAX, count: owned });
  }

  private nameOf(id: string): string {
    return workshopItemName(id, this.languageService) ?? id;
  }
}
