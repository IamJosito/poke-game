import { DecimalPipe, isPlatformBrowser, NgOptimizedImage } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  PLATFORM_ID,
  signal,
  viewChild,
} from '@angular/core';
import { map } from 'rxjs';
import { TranslationKey } from '../../i18n/translations';
import { NICKNAME_MAX, PokemonCopy, StatValues } from '../../models/capture.model';
import { PokemonType } from '../../models/pokemon-detail.model';
import { Pokemon } from '../../models/pokemon.model';
import { cleanNickname, setNickname } from '../../services/guest-team';
import { LanguageService } from '../../services/language.service';
import { TeamService } from '../../services/team.service';
import { PokeBallComponent } from '../../shared/PokeBall/poke-ball';
import { ToastService } from '../../shared/Toast/toast.service';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { TypeLabelComponent } from '../../shared/TypeLabel/type-label';
import { SoundService } from '../../sound/sound.service';
import { CaptureStore } from '../../store/capture.store';
import { shinySpriteUrl, spriteUrl } from '../../transformer/pokemon.transformer';

type StatKey = keyof StatValues;
type Names = { es: string; en: string };

/** The names of the Pokédex of the server, in both languages; `scripts/pokedex-catalog.mjs` makes it */
export type PokedexCatalog = {
  species: Record<string, PokemonType[]>;
  natures: Record<string, Names & { up: StatKey | null; down: StatKey | null }>;
  abilities: Record<string, Names>;
  moves: Record<string, Names & { type: PokemonType }>;
};

/** Loaded the first time the modal opens, and kept for the next ones */
let catalog: Promise<PokedexCatalog> | null = null;

export function loadCatalog(): Promise<PokedexCatalog> {
  catalog ??= import('./pokedex-catalog.json').then(
    (loaded) => loaded.default as unknown as PokedexCatalog,
  );
  return catalog;
}

/** The cry of each Pokémon, from PokeAPI */
export function cryUrl(id: number): string {
  return `https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon/latest/${id}.ogg`;
}

const STATS: readonly { key: StatKey; label: TranslationKey }[] = [
  { key: 'hp', label: 'stats.hp' },
  { key: 'attack', label: 'stats.attack' },
  { key: 'defense', label: 'stats.defense' },
  { key: 'specialAttack', label: 'stats.special-attack' },
  { key: 'specialDefense', label: 'stats.special-defense' },
  { key: 'speed', label: 'stats.speed' },
];

/** The highest stat fills this much of its bar, so the bars can be compared */
const TOP_BAR = 0.88;

type Tab = 'info' | 'stats' | 'moves';

/**
 * Everything about one copy: its nickname, which can be changed here, its nature, ability, stats,
 * experience and moves. It plays the cry of the Pokémon as it opens.
 */
@Component({
  selector: 'app-pokemon-data',
  templateUrl: './pokemon-data.html',
  styleUrls: ['./data-row.scss', './pokemon-data.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, DecimalPipe, NgOptimizedImage, PokeBallComponent, TypeLabelComponent],
})
export class PokemonDataComponent {
  private readonly captureStore = inject(CaptureStore);
  private readonly teamService = inject(TeamService);
  private readonly language = inject(LanguageService);
  private readonly toasts = inject(ToastService);
  private readonly sound = inject(SoundService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly nicknameInput = viewChild<ElementRef<HTMLInputElement>>('nicknameInput');

  readonly copy = input.required<PokemonCopy>();
  readonly pokemon = input.required<Pokemon>();
  readonly closed = output<void>();

  protected readonly nicknameMax = NICKNAME_MAX;
  protected readonly tabs: readonly { id: Tab; key: TranslationKey }[] = [
    { id: 'info', key: 'pokemonData.info' },
    { id: 'stats', key: 'pokemonData.stats' },
    { id: 'moves', key: 'pokemonData.moves' },
  ];
  /** Only phones show one section at a time */
  protected readonly tab = signal<Tab>('stats');
  protected readonly editing = signal(false);
  protected readonly draft = signal('');
  private readonly names = signal<PokedexCatalog | null>(null);

  protected readonly sprite = computed(() =>
    this.copy().shiny ? shinySpriteUrl(this.pokemon().id) : spriteUrl(this.pokemon().id),
  );
  protected readonly types = computed(() => this.names()?.species[this.pokemon().id] ?? []);
  private readonly nature = computed(() => this.names()?.natures[this.copy().nature]);
  protected readonly natureName = computed(() => this.nameOf(this.nature(), this.copy().nature));
  protected readonly abilityName = computed(() =>
    this.nameOf(this.names()?.abilities[this.copy().ability], this.copy().ability),
  );
  protected readonly capturedOn = computed(() =>
    new Intl.DateTimeFormat(this.language.language(), { dateStyle: 'medium' }).format(
      new Date(this.copy().capturedAt),
    ),
  );
  protected readonly genderKey = computed((): TranslationKey => {
    const { gender } = this.copy();
    return gender ? `pokemonData.${gender}` : 'pokemonData.genderless';
  });

  protected readonly experience = computed(() => {
    const { experience, experienceToNext, level } = this.copy();
    const total = experience + experienceToNext;
    return {
      top: experienceToNext === 0,
      next: level + 1,
      total,
      percent: total ? (experience * 100) / total : 100,
    };
  });

  /** Each stat with the arrow of its nature: up, down or none */
  protected readonly stats = computed(() => {
    const { stats } = this.copy();
    const nature = this.nature();
    const raised = nature?.up !== nature?.down ? nature?.up : null;
    const lowered = nature?.up !== nature?.down ? nature?.down : null;
    const scale = Math.max(1, ...STATS.map(({ key }) => stats[key])) / TOP_BAR;
    return STATS.map(({ key, label }) => ({
      key,
      label,
      value: stats[key],
      percent: (stats[key] * 100) / scale,
      effect: key === raised ? 'up' : key === lowered ? 'down' : null,
    }));
  });

  protected readonly moves = computed(() =>
    this.copy().moves.map(({ id, pp }) => {
      const move = this.names()?.moves[id];
      return { id, pp, name: this.nameOf(move, id), type: move?.type ?? null };
    }),
  );

  private cry: HTMLAudioElement | null = null;

  constructor() {
    void loadCatalog().then((loaded) => this.names.set(loaded));
    afterNextRender(() => {
      // A modal dialog traps the focus. `showModal` is missing in the test DOM
      this.dialog().nativeElement.showModal?.();
      this.playCry();
    });
    inject(DestroyRef).onDestroy(() => this.cry?.pause());
  }

  /** The cry respects the sound settings: nothing when the effects are off */
  private playCry(): void {
    const { muted, effects, volume } = this.sound.settings();
    if (!this.isBrowser || muted || !effects || typeof Audio === 'undefined') {
      return;
    }
    this.cry = new Audio(cryUrl(this.pokemon().id));
    this.cry.volume = volume;
    // Browsers that cannot play it, or that block it, stay quiet
    this.cry.play()?.catch(() => undefined);
  }

  private nameOf(names: Names | undefined, slug: string): string {
    return names?.[this.language.language()] ?? slug.replaceAll('-', ' ');
  }

  protected editNickname(): void {
    this.draft.set(this.copy().nickname ?? this.pokemon().displayName);
    this.editing.set(true);
    setTimeout(() => this.nicknameInput()?.nativeElement.select());
  }

  protected typeDraft(event: Event): void {
    this.draft.set((event.target as HTMLInputElement).value);
  }

  /** The same name as the species takes the nickname off; a short notice confirms it */
  protected async saveNickname(): Promise<void> {
    const copy = this.copy();
    let nickname = cleanNickname(this.draft());
    if (nickname === this.pokemon().displayName) {
      nickname = null;
    }
    this.editing.set(false);
    if (nickname === copy.nickname) {
      return;
    }
    this.sound.play('select');
    const saved = await this.captureStore.changeCopies(
      setNickname(this.captureStore.copies(), copy.id, nickname),
      () =>
        this.teamService.setNickname(copy.id, nickname).pipe(
          map((answer) => ({
            boxSize: this.captureStore.boxSize(),
            boxes: this.captureStore.boxes(),
            copies: this.captureStore
              .copies()
              .map((other) => (other.id === answer.id ? answer : other)),
          })),
        ),
      'errors.nickname',
    );
    if (saved) {
      this.toasts.success(this.language.translate('pokemonData.nicknameSaved'));
    } else {
      this.toasts.error(this.language.translate('errors.nickname'));
    }
  }

  protected onNicknameKey(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      event.preventDefault();
      void this.saveNickname();
    }
  }

  /** Escape leaves the nickname first, then closes */
  protected close(event?: Event): void {
    event?.preventDefault();
    if (event && this.editing()) {
      this.editing.set(false);
      return;
    }
    this.closed.emit();
  }
}
