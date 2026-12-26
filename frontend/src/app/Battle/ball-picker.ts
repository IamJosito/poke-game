import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { BallInventoryService } from '../Minigames/CircleCatch/ball-inventory.service';
import { ballSpriteUrl } from '../Minigames/CircleCatch/balls/ball-catalog';
import { BallDefinition } from '../Minigames/CircleCatch/balls/ball.model';
import { BattleMember } from '../models/battle.model';
import { LanguageService } from '../services/language.service';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { BALLS_ON_SALE } from '../Shop/shop-catalog';
import { battleSprite, hpPercent } from './battle-view';

/**
 * The balls to throw at the wild Pokémon, with how many there are of each: those the trainer has and,
 * dimmed, the others of the shop. Choosing one costs nothing until it is thrown
 */
@Component({
  selector: 'app-ball-picker',
  templateUrl: './ball-picker.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PgIconComponent, TranslatePipe],
})
export class BallPickerComponent {
  protected readonly language = inject(LanguageService).language;
  private readonly inventory = inject(BallInventoryService);

  /** The wild Pokémon */
  readonly rival = input.required<BattleMember>();
  readonly name = input.required<string>();
  readonly picked = output<BallDefinition>();
  /** Closed to go on with what there was behind */
  readonly closed = output<void>();
  readonly toBattle = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly percent = computed(() => hpPercent(this.rival()));
  protected readonly image = computed(() => {
    const { pokemonId, shiny } = this.rival().transformedInto ?? this.rival();
    return battleSprite(pokemonId, { shiny });
  });
  protected readonly rows = computed(() => {
    const counts = this.inventory.counts();
    const owned = this.inventory.owned();
    const others = BALLS_ON_SALE.map(({ ball }) => ball).filter((ball) => !owned.includes(ball));
    return [...owned, ...others].map((ball) => ({
      ball,
      image: ballSpriteUrl(ball),
      left: counts.get(ball.name) ?? 0,
    }));
  });

  constructor() {
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  /** Escape: the parent removes the dialog */
  protected cancel(event: Event): void {
    event.preventDefault();
    this.closed.emit();
  }
}
