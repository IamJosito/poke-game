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
import { CardStyle } from '../../models/trainer.model';
import { LanguageService } from '../../services/language.service';
import { SessionStorageService } from '../../services/session-storage.service';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { CaptureStore } from '../../store/capture.store';
import { InventoryStore } from '../../store/inventory.store';
import { PokemonStore } from '../../store/pokemon.store';
import { TrainerStore } from '../../store/trainer.store';
import { WalletStore } from '../../store/wallet.store';
import { trainerSpriteName, trainerSpriteUrl } from '../../transformer/trainer.transformer';
import { CARD_STYLES, findCardStyle, findSprite } from '../catalog/catalog';
import { CharacterPickerComponent } from '../CharacterPicker/character-picker';
import { DesignOption, DesignSelectComponent } from './DesignSelect/design-select';
import { TeamMember, TrainerCardData } from './designs/card-design';
import { ClassicCardComponent } from './designs/classic-card';
import { CollectorCardComponent } from './designs/collector-card';
import { HologramCardComponent } from './designs/hologram-card';
import { JournalCardComponent } from './designs/journal-card';
import { LeaguePassCardComponent } from './designs/league-pass-card';
import { PassportCardComponent } from './designs/passport-card';
import { PixelCardComponent } from './designs/pixel-card';

/** The species of the first generation, the ones the Pokédex counts */
const POKEDEX_SIZE = 151;
const TEAM_SIZE = 6;

/**
 * Modal with the card of the trainer, in the design they chose. Over it, in one row, the list
 * of designs, the way to the shop when one not bought is being previewed, and the X. Pressing
 * the character opens the picker.
 */
@Component({
  selector: 'app-trainer-card',
  templateUrl: './trainer-card.html',
  styleUrl: './trainer-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    RouterLink,
    CharacterPickerComponent,
    DesignSelectComponent,
    ClassicCardComponent,
    JournalCardComponent,
    PassportCardComponent,
    PixelCardComponent,
    LeaguePassCardComponent,
    HologramCardComponent,
    CollectorCardComponent,
  ],
})
export class TrainerCardComponent {
  protected readonly trainerStore = inject(TrainerStore);
  private readonly captureStore = inject(CaptureStore);
  private readonly inventory = inject(InventoryStore);
  private readonly pokemonStore = inject(PokemonStore);
  private readonly wallet = inject(WalletStore);
  private readonly languageService = inject(LanguageService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly language = this.languageService.language;
  private readonly user = inject(SessionStorageService).user;

  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly pickingCharacter = signal(false);
  /** A design not bought yet that is on the card only to see it; it is not saved */
  protected readonly preview = signal<string | null>(null);
  /** A design just chosen, shown while it is saved */
  private readonly choosing = signal<string | null>(null);

  /** The design the trainer wears */
  private readonly worn = computed(() => findCardStyle(this.trainerStore.cardStyleId()));
  /** The design on the card: the one previewed, the one being saved or the one worn */
  protected readonly shown = computed(() =>
    findCardStyle(this.preview() ?? this.choosing() ?? this.worn().id),
  );
  protected readonly previewPrice = computed(() =>
    this.preview() ? `₽${this.format(this.shown().price)}` : null,
  );

  protected readonly options = computed((): DesignOption[] =>
    CARD_STYLES.map((style) => ({
      style,
      inUse: style.id === (this.choosing() ?? this.worn().id),
      locked: !this.owns(style),
    })),
  );

  private readonly caughtIds = this.captureStore.capturedIds;

  /** The species caught most recently, the latest first */
  private readonly team = computed((): TeamMember[] => {
    const pokemons = new Map(this.pokemonStore.pokemons().map((pokemon) => [pokemon.id, pokemon]));
    const latest = new Map<number, number>();
    for (const { pokemonId, capturedAt } of this.captureStore.copies()) {
      latest.set(pokemonId, Math.max(latest.get(pokemonId) ?? 0, Date.parse(capturedAt)));
    }
    // Until the copies arrive, the last ones in the Pokédex
    const ids = latest.size
      ? [...latest].sort((a, b) => b[1] - a[1]).map(([id]) => id)
      : [...this.caughtIds()].sort((a, b) => b - a);
    return ids
      .filter((id) => this.caughtIds().has(id) && pokemons.has(id))
      .slice(0, TEAM_SIZE)
      .map((id) => {
        const { displayName, spriteUrl } = pokemons.get(id)!;
        return { id, name: displayName, spriteUrl };
      });
  });

  protected readonly data = computed((): TrainerCardData => {
    const user = this.user();
    const sprite = findSprite(this.trainerStore.spriteId());
    return {
      name: user?.username ?? this.languageService.translate('nav.guest'),
      trainerId: String(user?.id ?? 0).padStart(6, '0'),
      money: this.wallet.wallet().pokedollars,
      caught: this.caughtIds().size,
      total: POKEDEX_SIZE,
      startedAt: user?.createdAt ? this.formatDate(user.createdAt) : null,
      sprite: {
        url: trainerSpriteUrl(sprite.id),
        name: trainerSpriteName(sprite.id),
        artist: sprite.artist,
      },
      team: this.team(),
    };
  });

  constructor() {
    // To know which of the designs on sale have been bought
    this.inventory.show();
    this.wallet.show();
    // The dates of the captures say which ones are the latest
    this.captureStore.loadCopies();
    // A failure from the last time the card was open is old news
    this.trainerStore.dismissError();
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  /** Wears a design the trainer has at once; one not bought is only previewed */
  protected async pick(id: string): Promise<void> {
    const style = findCardStyle(id);
    if (!this.owns(style)) {
      this.preview.set(style.id);
      return;
    }
    this.preview.set(null);
    if (style.id === (this.choosing() ?? this.worn().id)) {
      return;
    }
    this.trainerStore.dismissError();
    this.choosing.set(style.id);
    try {
      await this.trainerStore.change({ cardStyle: style.id });
    } finally {
      // Saved, it is the one worn now; if it failed, the old one comes back
      if (this.choosing() === style.id) {
        this.choosing.set(null);
      }
    }
  }

  protected openPicker(): void {
    this.trainerStore.dismissError();
    this.pickingCharacter.set(true);
  }

  protected closePicker(): void {
    this.trainerStore.dismissError();
    this.pickingCharacter.set(false);
    // The card cannot take the focus until the picker over it is gone
    afterNextRender(
      () =>
        this.host.nativeElement
          .querySelector<HTMLButtonElement>('[data-testid="change-character"]')
          ?.focus(),
      { injector: this.injector },
    );
  }

  /** The dialog covers the whole window, so a click on it is a click outside the card */
  protected onClick(event: MouseEvent): void {
    const target = event.target as HTMLElement;
    if (target === this.dialog().nativeElement || target.dataset['backdrop'] !== undefined) {
      this.close();
    }
  }

  protected close(event?: Event): void {
    // Escape: the parent removes the dialog
    event?.preventDefault();
    this.closed.emit();
  }

  private owns(style: CardStyle): boolean {
    return style.price === 0 || this.inventory.owns('card-style', style.id);
  }

  private format(value: number): string {
    return new Intl.NumberFormat(this.language()).format(value);
  }

  private formatDate(iso: string): string {
    const date = new Date(iso);
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    return this.language() === 'es' ? `${day}/${month}/${year}` : `${month}/${day}/${year}`;
  }
}
