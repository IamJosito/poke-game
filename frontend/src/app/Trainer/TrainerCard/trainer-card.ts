import { DatePipe, DecimalPipe, NgOptimizedImage } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { LanguageService } from '../../services/language.service';
import { SessionStorageService } from '../../services/session-storage.service';
import { PokeBallComponent } from '../../shared/PokeBall/poke-ball';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { CaptureStore } from '../../store/capture.store';
import { InventoryStore } from '../../store/inventory.store';
import { PokemonStore } from '../../store/pokemon.store';
import { TrainerStore } from '../../store/trainer.store';
import { trainerSpriteName, trainerSpriteUrl } from '../../transformer/trainer.transformer';
import { CARD_STYLES, findCardStyle, findSprite } from '../catalog/catalog';
import { CharacterPickerComponent } from '../CharacterPicker/character-picker';

const STARS = 5;
const MEDAL_SLOTS = 8;

/**
 * Modal with the card of the trainer: their data, medals and caught Pokémon.
 * Pressing the character opens the picker, and the colours are chosen at the bottom.
 */
@Component({
  selector: 'app-trainer-card',
  templateUrl: './trainer-card.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    DatePipe,
    DecimalPipe,
    NgOptimizedImage,
    RouterLink,
    PokeBallComponent,
    CharacterPickerComponent,
  ],
})
export class TrainerCardComponent {
  protected readonly trainerStore = inject(TrainerStore);
  private readonly captureStore = inject(CaptureStore);
  protected readonly inventory = inject(InventoryStore);
  private readonly pokemonStore = inject(PokemonStore);
  private readonly injector = inject(Injector);
  protected readonly language = inject(LanguageService).language;
  protected readonly user = inject(SessionStorageService).user;

  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly characterButton = viewChild<ElementRef<HTMLButtonElement>>('characterButton');

  // Nothing gives money, stars or medals yet: they arrive with the shop and the tasks
  protected readonly money = 0;
  protected readonly stars = Array.from({ length: STARS });
  protected readonly medals = Array.from({ length: MEDAL_SLOTS }, (_, index) => index + 1);

  protected readonly cardStyles = CARD_STYLES;

  protected readonly pickingCharacter = signal(false);

  protected readonly sprite = computed(() => findSprite(this.trainerStore.spriteId()));
  protected readonly spriteUrl = computed(() => trainerSpriteUrl(this.sprite().id));
  protected readonly spriteName = computed(() => trainerSpriteName(this.sprite().id));
  protected readonly cardStyle = computed(() => findCardStyle(this.trainerStore.cardStyleId()));
  protected readonly caught = computed(() => {
    const ids = this.captureStore.capturedIds();
    return this.pokemonStore.pokemons().filter(({ id }) => ids.has(id));
  });

  protected readonly trainerId = computed(() => String(this.user()?.id ?? 0).padStart(6, '0'));
  protected readonly dateFormat = computed(() =>
    this.language() === 'es' ? 'dd/MM/yyyy' : 'MM/dd/yyyy',
  );

  constructor() {
    // To know which of the card styles on sale have been bought
    this.inventory.show();
    // A failure from the last time the card was open is old news
    this.trainerStore.dismissError();
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  protected openPicker(): void {
    this.trainerStore.dismissError();
    this.pickingCharacter.set(true);
  }

  protected closePicker(): void {
    this.trainerStore.dismissError();
    this.pickingCharacter.set(false);
    // The card cannot take the focus until the picker over it is gone
    afterNextRender(() => this.characterButton()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  /** The dialog covers the whole window, so a click on it is a click outside the card */
  protected onClick(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) {
      this.close();
    }
  }

  protected close(event?: Event): void {
    // Escape: the parent removes the dialog
    event?.preventDefault();
    this.closed.emit();
  }
}
