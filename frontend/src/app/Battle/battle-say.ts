import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  ViewEncapsulation,
} from '@angular/core';
import { PokedexCatalog } from '../catalog/pokedex-catalog';
import { Language } from '../i18n/translations';
import { BattleMoveSlot, BlockReason, MoveBlock } from '../models/battle.model';
import { LanguageService } from '../services/language.service';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { BattleMenu } from './battle-director';
import { MoveCardComponent } from './move-card';

/** In the order they are told */
const REASONS: BlockReason[] = [
  'ENCORED',
  'DISABLED',
  'TAUNTED',
  'SEALED',
  'CHOICE',
  'VEST',
  'BERRY',
  'RECENT',
  'SILENCED',
  'HEALING',
  'TORMENTED',
];

/**
 * The box of the message. While a move is chosen it also tells what blocks some of them or how to
 * see what they do and, on a wide screen, the card of the one that is pointed at
 */
@Component({
  selector: 'app-battle-say',
  templateUrl: './battle-say.html',
  styleUrl: './battle-say.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, PgIconComponent, MoveCardComponent],
  host: { class: 'pg-say', role: 'status', 'aria-live': 'polite', 'data-message': '' },
})
export class BattleSayComponent {
  readonly message = input.required<string>();
  /** Under the message, smaller */
  readonly hint = input('');
  readonly menu = input.required<BattleMenu>();
  readonly moves = input.required<BattleMoveSlot[]>();
  readonly catalog = input.required<PokedexCatalog | null>();
  readonly language = input.required<Language>();
  /** The player's Pokémon */
  readonly name = input('');
  readonly phone = input(false);
  /** Somebody has to come out first, so the moves are only there behind */
  readonly replacing = input(false);
  /** The move whose card is shown */
  readonly viewed = input<string | null>(null);
  readonly back = output<void>();

  private readonly translations = inject(LanguageService);

  protected readonly choosing = computed(() => this.menu() === 'moves' && !this.replacing());
  protected readonly card = computed(() =>
    this.choosing() && !this.phone() ? this.viewed() : null,
  );

  /** One sentence for each thing that blocks some move, with the turns it has left */
  protected readonly blocks = computed(() => {
    if (!this.choosing()) {
      return [];
    }
    const blocked = this.moves().filter(({ block }) => block);
    return REASONS.flatMap((reason) => {
      const slot = blocked.find(({ block }) => block!.reason === reason);
      return slot ? [this.told(slot.id, slot.block!)] : [];
    });
  });

  private told(id: string, { reason, turns, move }: MoveBlock): string {
    const which = move ?? id;
    return this.translations.translate(
      turns === 1 ? (`battleBlockLast.${reason}` as const) : (`battleBlock.${reason}` as const),
      {
        name: this.name(),
        move: this.catalog()?.moves[which]?.[this.language()] ?? which.replaceAll('-', ' '),
        count: turns ?? 0,
      },
    );
  }
}
