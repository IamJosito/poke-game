import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { BracketSlot, EntrantSlotComponent } from './entrant-slot';
import { roundKey } from './rounds';

/** The whole tree, in pixels: half of the entrants come from each side and meet in the middle */
const WIDTH = 1020;
/** Where the column of each of the first three rounds starts, from its side, and how wide it is */
const COLUMNS = [
  { from: 0, width: 156 },
  { from: 172, width: 120 },
  { from: 308, width: 112 },
] as const;
/** The middle of the first battle of the column, and how far the next one is */
const FIRST_MIDDLE = 70;
const STEP = 140;
/** Half of a battle: two places of 30 and the 6 between them */
const HALF = 33;
/** The panel of the final starts here */
const FINAL_FROM = 434;

type Line = { left: number; top: number; width: number; height: number };

/** The middle of a battle of that round, counted from the top of its side */
function middleOf(round: number, battle: number): number {
  const apart = STEP * 2 ** round;
  return FIRST_MIDDLE + (apart - STEP) / 2 + apart * battle;
}

/** From a battle to the next one of who wins it: across, up or down, and across again */
function linesOf(round: number, battle: number, right: boolean, thick: number): Line[] {
  const { from, width } = COLUMNS[round];
  const start = from + width;
  const middle = middleOf(round, battle) - 1;
  const lines: Line[] = [];
  if (round === COLUMNS.length - 1) {
    lines.push({ left: start, top: middle, width: FINAL_FROM - start, height: thick });
  } else {
    const next = middleOf(round + 1, Math.floor(battle / 2)) - 1;
    lines.push(
      { left: start, top: middle, width: 8, height: thick },
      {
        left: start + 7,
        top: Math.min(middle, next),
        width: thick,
        height: Math.abs(next - middle) + 2,
      },
      { left: start + 8, top: next, width: 8, height: thick },
    );
  }
  return right ? lines.map((line) => ({ ...line, left: WIDTH - line.left - line.width })) : lines;
}

/** The bracket of a wide screen, all at once: the way of the player so far is in gold */
@Component({
  selector: 'app-bracket-tree',
  templateUrl: './bracket-tree.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EntrantSlotComponent, TranslatePipe],
  host: { class: 'relative block h-[560px] w-[1020px] shrink-0' },
})
export class BracketTreeComponent {
  readonly bracket = input.required<BracketSlot[][][]>();
  /** The one marked, from 1 */
  readonly round = input.required<number>();
  /** The battles the player has won */
  readonly wins = input.required<number>();

  protected readonly roundKey = roundKey;

  /** The first three rounds, each half of them at its side */
  protected readonly columns = computed(() =>
    [false, true].flatMap((right) =>
      COLUMNS.map(({ from, width }, place) => {
        const battles = this.bracket()[place];
        const half = battles.length / 2;
        const left = right ? WIDTH - from - width : from;
        return {
          key: `${place}-${right}`,
          round: place + 1,
          left,
          width,
          size: place < 2 ? ('small' as const) : ('none' as const),
          battles: battles
            .slice(right ? half : 0, right ? undefined : half)
            .map((slots, battle) => ({
              slots,
              top: middleOf(place, battle) - HALF,
              lines: linesOf(place, battle, right, 2),
              won: !right && battle === 0 && place < this.wins() ? linesOf(place, 0, false, 3) : [],
            })),
        };
      }),
    ),
  );
  protected readonly final = computed(() => this.bracket()[3][0]);
}
