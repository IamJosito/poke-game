import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RivalFace } from '../models/trainer.model';
import { LanguageService } from '../services/language.service';
import { LeaderSpriteComponent } from '../shared/LeaderSprite/leader-sprite';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';

/** Someone in a place of the bracket; `fresh` when they have just got there. Null while it is not known who */
export type BracketSlot = {
  index: number;
  face: RivalFace;
  player: boolean;
  out: boolean;
  fresh: boolean;
} | null;

/** How big the sprites are, and the width kept for them so the names are in line */
const SPRITES = { small: [0.3, 17], medium: [0.43, 25], big: [0.7, null] } as const;

/** A place of the bracket: who is in it, or «To be decided» */
@Component({
  selector: 'app-entrant-slot',
  template: `
    @if (slot(); as entrant) {
      @if (sprite(); as sprite) {
        <span class="flex shrink-0 justify-center" [style.width.px]="sprite.width">
          <app-leader-sprite [leader]="entrant.face" [scale]="sprite.scale" />
        </span>
      }
      <span class="min-w-0 max-w-full truncate" [title]="name()">{{ name() }}</span>
      @if (entrant.out) {
        <span class="sr-only">{{ 'tournament.out' | translate }}</span>
      }
    } @else {
      {{ 'tournament.undecided' | translate }}
    }
  `,
  styleUrl: './entrant-slot.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LeaderSpriteComponent, TranslatePipe],
  host: {
    class: 'pg-slot',
    '[class.pg-vac]': '!slot()',
    '[class.big]': "size() === 'big'",
    '[class.player]': 'slot()?.player',
    '[class.out]': 'slot()?.out',
    '[class.fresh]': 'slot()?.fresh',
    '[attr.data-entrant]': "slot()?.index ?? 'none'",
  },
})
export class EntrantSlotComponent {
  private readonly language = inject(LanguageService);

  readonly slot = input.required<BracketSlot>();
  /** `none` when there is only room for the name */
  readonly size = input<keyof typeof SPRITES | 'none'>('small');

  protected readonly name = computed(() => this.slot()?.face.name[this.language.language()] ?? '');
  protected readonly sprite = computed(() => {
    const size = this.size();
    if (size === 'none') {
      return null;
    }
    const [scale, width] = SPRITES[size];
    return { scale, width };
  });
}
