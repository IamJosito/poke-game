import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { SPECIES_COUNT } from '../catalog/species';
import { LanguageService } from '../services/language.service';
import { MEDAL_COUNT, MEDALS_WON } from '../services/medals';
import { BATTLES_ITEM, LEADERS_ITEM } from '../shared/Navigation/nav-items';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { AuthStore } from '../store/auth.store';
import { BattleZoneStore } from '../store/battle-zone.store';
import { CaptureStore } from '../store/capture.store';
import { GymStore } from '../store/gym.store';
import { PokemonStore } from '../store/pokemon.store';
import { ReputationStore } from '../store/reputation.store';
import { TrainerStore } from '../store/trainer.store';
import { spriteUrl } from '../transformer/pokemon.transformer';
import { trainerSpriteUrl } from '../transformer/trainer.transformer';
import type { TranslationKey } from '../i18n/translations';

/** One of the two ways to play, as its card shows it */
type Mode = {
  id: 'leaders' | 'battles';
  title: TranslationKey;
  text: TranslationKey;
  action: TranslationKey;
  /** Null until it can be played */
  link: string | null;
  scene: string;
  /** Who stands in the scene */
  art: string;
};

const MODES: Mode[] = [
  {
    id: 'leaders',
    title: LEADERS_ITEM.label,
    text: 'home.leadersText',
    action: 'home.seeLeaders',
    link: LEADERS_ITEM.path,
    scene: 'pg-gimnasio',
    art: trainerSpriteUrl('misty'),
  },
  {
    id: 'battles',
    title: BATTLES_ITEM.label,
    text: 'home.battlesText',
    action: 'home.fight',
    link: BATTLES_ITEM.path,
    scene: 'pg-pradera',
    // Buizel
    art: spriteUrl(418),
  },
];

type Section = {
  link: string;
  /** The pixel drawing, in `public/assets/ui/sprites` */
  icon: string;
  titleKey: TranslationKey;
  textKey: TranslationKey;
  actionKey: TranslationKey;
};

const SECTIONS: Section[] = [
  {
    link: '/arcade',
    icon: 'arcade',
    titleKey: 'home.arcadeTitle',
    textKey: 'home.arcadeText',
    actionKey: 'home.play',
  },
  {
    link: '/idle',
    icon: 'recoleccion',
    titleKey: 'nav.gathering',
    textKey: 'home.idleText',
    actionKey: 'home.gather',
  },
  {
    link: '/training',
    icon: 'entrenamiento',
    titleKey: 'home.trainingTitle',
    textKey: 'home.trainingText',
    actionKey: 'training.train',
  },
];

/** Part of the way from which the next level is said to be close */
const CLOSE_PERCENT = 75;

@Component({
  selector: 'app-home',
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, RouterLink, ScreenComponent, PgIconComponent],
  // Each visit asks for the zones again
  providers: [BattleZoneStore],
})
export class HomeComponent {
  protected readonly authStore = inject(AuthStore);
  protected readonly modes = MODES;
  protected readonly sections = SECTIONS;
  protected readonly phone = inject(PHONE_SCREEN)();
  protected readonly medals = inject(MEDALS_WON);
  protected readonly medalCount = MEDAL_COUNT;
  protected readonly medalList = Array.from({ length: MEDAL_COUNT }, (_, index) => index);
  protected readonly pokedexSize = SPECIES_COUNT;

  private readonly captures = inject(CaptureStore);
  private readonly pokemonStore = inject(PokemonStore);
  private readonly reputationStore = inject(ReputationStore);
  private readonly trainer = inject(TrainerStore);
  private readonly zones = inject(BattleZoneStore);
  private readonly gyms = inject(GymStore);
  private readonly language = inject(LanguageService);

  /**
   * The page is prerendered without a user, so the content waits for the browser, where the
   * session is known. Otherwise the first render would not match the prerendered HTML.
   */
  protected readonly ready = signal(false);

  protected readonly trainerSprite = computed(() => trainerSpriteUrl(this.trainer.spriteId()));

  /** How many zones are open; a visitor has none, and only catches */
  protected readonly zonesText = computed(() => {
    if (!this.authStore.isLoggedIn()) {
      return this.language.translate('home.onlyCatch');
    }
    const count = this.zones.count();
    return count ? this.language.translate('home.openZones', count) : '';
  });

  protected readonly caught = computed(() => this.captures.capturedCounts().size);
  protected readonly caughtPercent = computed(() =>
    Math.round((this.caught() / SPECIES_COUNT) * 100),
  );

  /** Without the answer of the server yet, the first level with nothing in it */
  protected readonly reputation = computed(
    () => this.reputationStore.reputation() ?? { level: 1, points: 0, next: 100 },
  );
  protected readonly reputationPercent = computed(() => {
    const { points, next } = this.reputation();
    return next ? Math.min(100, Math.max(0, Math.round((points / next) * 100))) : 100;
  });
  /** Cheers only when the next level is really near */
  protected readonly levelHint = computed(() =>
    !this.reputation().next
      ? 'reputation.barMax'
      : this.reputationPercent() >= CLOSE_PERCENT
        ? 'home.nextLevelClose'
        : 'home.nextLevelFar',
  );
  protected readonly pending = this.reputationStore.pending;

  /** The species registered last in the Pokédex: the one whose first copy is the newest */
  protected readonly latest = computed(() => {
    const firstCaught = new Map<number, string>();
    for (const { pokemonId, capturedAt } of this.captures.copies()) {
      const before = firstCaught.get(pokemonId);
      if (before === undefined || capturedAt < before) {
        firstCaught.set(pokemonId, capturedAt);
      }
    }
    let latest: { id: number; at: string } | null = null;
    for (const [id, at] of firstCaught) {
      if (!latest || at > latest.at) {
        latest = { id, at };
      }
    }
    return latest ? this.species(latest.id) : null;
  });

  /** The first of the team */
  protected readonly partner = computed(() => {
    const lead = this.captures
      .copies()
      .filter(({ teamSlot }) => teamSlot !== null)
      .sort((a, b) => a.teamSlot! - b.teamSlot!)[0];
    return lead ? this.species(lead.pokemonId) : null;
  });

  constructor() {
    afterNextRender(() => {
      this.ready.set(true);
      if (this.authStore.isLoggedIn()) {
        this.reputationStore.show();
        this.captures.loadCopies();
        // Only read: the zones stay new until they are seen in their own screen
        void this.zones.read();
        void this.gyms.load();
      }
    });
  }

  private species(id: number): { id: number; name: string; sprite: string } {
    const name = this.pokemonStore.pokemons().find((pokemon) => pokemon.id === id)?.displayName;
    return { id, name: name ?? `#${id}`, sprite: spriteUrl(id) };
  }
}
