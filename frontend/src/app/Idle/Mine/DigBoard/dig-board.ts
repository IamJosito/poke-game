import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { TranslationKey } from '../../../i18n/translations';
import { Board } from '../../../models/mine.model';
import { TranslatePipe } from '../../../shared/TranslatePipe/translate.pipe';
import { workshopItemImage } from '../../../Workshop/workshop-items';
import { isUnearthed } from '../board';

/** The colour of the rock over a cell by the hits it still takes */
const ROCK = ['', 'bg-[#b08968]', 'bg-[#8b6b4a]', 'bg-[#5c4632]'];

/**
 * The rock of an expedition: the crack that shows how much is left before it falls, the minerals
 * under a faint grid and what each hit opens
 */
@Component({
  selector: 'app-dig-board',
  templateUrl: './dig-board.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  host: { class: 'flex flex-col items-center gap-3' },
})
export class DigBoardComponent {
  readonly board = input.required<Board>();
  readonly disabled = input(false);
  readonly hit = output<number>();

  protected readonly rock = ROCK;
  protected readonly legend = [1, 2, 3];

  /** From 0 to 100: how far the crack has gone */
  protected readonly crack = computed(() => {
    const { clicks, maxClicks } = this.board();
    return Math.round(Math.min(1, clicks / (maxClicks || 1)) * 100);
  });

  protected readonly cells = computed(() => {
    const { columns, hardness } = this.board();
    return hardness.map((hits, index) => ({
      index,
      hits,
      row: Math.floor(index / columns) + 1,
      column: (index % columns) + 1,
    }));
  });

  protected readonly minerals = computed(() => {
    const board = this.board();
    return board.minerals.map((mineral) => ({
      id: `${mineral.x}-${mineral.y}`,
      name: `materials.${mineral.itemId}` as TranslationKey,
      image: workshopItemImage(mineral.itemId),
      unearthed: isUnearthed(board, mineral),
      left: (mineral.x / board.columns) * 100,
      top: (mineral.y / board.rows) * 100,
      width: (mineral.width / board.columns) * 100,
      height: (mineral.height / board.rows) * 100,
    }));
  });
}
