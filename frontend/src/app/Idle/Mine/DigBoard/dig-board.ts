import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { TranslationKey } from '../../../i18n/translations';
import { Board, PickaxeId } from '../../../models/mine.model';
import { PickaxeIconComponent } from '../../../shared/PickaxeIcon/pickaxe-icon';
import { REDUCED_MOTION } from '../../../shared/reduced-motion';
import { TranslatePipe } from '../../../shared/TranslatePipe/translate.pipe';
import { SoundService } from '../../../sound/sound.service';
import { dig as digBoard, isUnearthed } from '../board';
import { mineralArt } from '../mineral-art';
import { RockCrackComponent } from './rock-crack';

/** The colour of the rock over a cell by the hits it still takes */
const ROCK = [
  'border-[rgb(51_56_74/0.16)]',
  'border-[rgb(31_24_16/0.28)] bg-[#b08968]',
  'border-[rgb(31_24_16/0.28)] bg-[#8b6b4a]',
  'border-[rgb(31_24_16/0.28)] bg-[#5c4632]',
];
const SWATCH = ['', 'bg-[#b08968]', 'bg-[#8b6b4a]', 'bg-[#5c4632]'];

/** Seconds the swing of the pickaxe takes to reach the rock */
const SWING = 0.15;
/** Semitones the blow of the pickaxe moves up or down */
const BLOW_RANGE = 2;

const unearthedCount = (board: Board) =>
  board.minerals.filter((mineral) => isUnearthed(board, mineral)).length;

/** The pieces that fall with the mine: where across the rock, how big and how late */
const RUBBLE = [
  [2, 3, 120],
  [14, 2, 0],
  [25, 4, 200],
  [39, 2, 80],
  [50, 3, 260],
  [62, 4, 40],
  [74, 2, 180],
  [85, 3, 100],
].map(([left, size, delay]) => ({ left, size: size * 4, delay }));

/**
 * The rock of an expedition: the crack that shows how much is left before it falls, the minerals
 * under a faint grid and what each hit opens
 */
@Component({
  selector: 'app-dig-board',
  templateUrl: './dig-board.html',
  styleUrl: './dig-board.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, PickaxeIconComponent, RockCrackComponent],
  host: { class: 'flex w-full flex-col items-center gap-3' },
})
export class DigBoardComponent {
  readonly board = input.required<Board>();
  readonly disabled = input(false);
  readonly pickaxe = input.required<PickaxeId>();
  /** The mine is coming down */
  readonly collapsing = input(false);
  readonly hit = output<number>();

  protected readonly rock = ROCK;
  protected readonly swatch = SWATCH;
  /** The hits each cell took when first seen, to mark those that have been struck since */
  private readonly untouched = new Map<number, number>();
  protected readonly legend = [1, 2, 3];
  protected readonly rubble = RUBBLE;
  private readonly reducedMotion = inject(REDUCED_MOTION);
  private readonly sound = inject(SoundService);
  /** The last blow of the pickaxe, over its cell */
  protected readonly strike = signal<{ id: number; left: number; top: number } | null>(null);
  private strikes = 0;

  /** From 0 to 100: how far the crack has gone */
  protected readonly crack = computed(() => {
    const { clicks, maxClicks } = this.board();
    return Math.round(Math.min(1, clicks / (maxClicks || 1)) * 100);
  });

  protected readonly cells = computed(() => {
    const { columns, hardness } = this.board();
    return hardness.map((hits, index) => {
      const first = this.untouched.get(index) ?? hits;
      this.untouched.set(index, first);
      return {
        index,
        hits,
        damaged: hits > 0 && hits < first,
        row: Math.floor(index / columns) + 1,
        column: (index % columns) + 1,
      };
    });
  });

  protected readonly minerals = computed(() => {
    const board = this.board();
    return board.minerals.map((mineral) => ({
      id: `${mineral.x}-${mineral.y}`,
      name: `materials.${mineral.itemId}` as TranslationKey,
      image: mineralArt(mineral.itemId),
      unearthed: isUnearthed(board, mineral),
      left: (mineral.x / board.columns) * 100,
      top: (mineral.y / board.rows) * 100,
      width: (mineral.width / board.columns) * 100,
      height: (mineral.height / board.rows) * 100,
    }));
  });

  protected dig(cell: number): void {
    if (!this.reducedMotion()) {
      const { columns, rows } = this.board();
      this.strike.set({
        id: ++this.strikes,
        left: (((cell % columns) + 0.5) / columns) * 100,
        top: ((Math.floor(cell / columns) + 0.5) / rows) * 100,
      });
    }
    this.playBlow(cell);
    this.hit.emit(cell);
  }

  /** The blow, the crack that grows with it and the mineral it may free */
  private playBlow(cell: number): void {
    const at = this.reducedMotion() ? 0 : SWING;
    const pitch = Math.floor(Math.random() * (BLOW_RANGE * 2 + 1)) - BLOW_RANGE;
    this.sound.play('pickHit', pitch, at);
    this.sound.play('crackGrow', 0, at + 0.07);
    const board = this.board();
    if (unearthedCount(digBoard(board, cell)) > unearthedCount(board)) {
      this.sound.play('mineralFound', 0, at + 0.2);
    }
  }
}
