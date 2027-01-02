import { NgOptimizedImage, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { DaycarePair, DaycareStage, MysteryEggStage } from '../../models/daycare.model';
import { TranslationKey } from '../../i18n/translations';
import { LanguageService } from '../../services/language.service';
import { ConfirmDialogComponent } from '../../shared/ConfirmDialog/confirm-dialog';
import { PgIconComponent } from '../../shared/PgIcon/pg-icon';
import { ScreenComponent } from '../../shared/Screen/screen.component';
import { ToastService } from '../../shared/Toast/toast.service';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { SoundService } from '../../sound/sound.service';
import { AuthStore } from '../../store/auth.store';
import { DaycareStore } from '../../store/daycare.store';
import { FriendBattleStore } from '../../store/friend-battle.store';
import { PokemonStore } from '../../store/pokemon.store';
import { shinySpriteUrl, spriteUrl } from '../../transformer/pokemon.transformer';
import { ChoosePairComponent } from './ChoosePair/choose-pair';
import { HatchDialogComponent } from './Hatch/hatch-dialog';

type Place =
  { slot: number; kind: 'couple'; pair: DaycarePair } | { slot: number; kind: 'free' | 'locked' };

const TAGS: Record<DaycareStage, { key: TranslationKey; style: string }> = {
  breeding: { key: 'daycare.breeding', style: '' },
  incubating: { key: 'daycare.incubating', style: 'pg-gold' },
  ready: { key: 'daycare.eggReady', style: 'pg-gr' },
};

const PROGRESS: Record<DaycareStage, TranslationKey> = {
  breeding: 'daycare.forEgg',
  incubating: 'daycare.forHatching',
  ready: 'daycare.readyToOpen',
};

/** How the card of the mystery egg looks at each stage; `progress` is null while there is no egg */
const MYSTERY: Record<
  MysteryEggStage,
  {
    tag: TranslationKey;
    style: string;
    text: TranslationKey;
    progress: TranslationKey | null;
  }
> = {
  available: {
    tag: 'daycare.mysteryAvailable',
    style: 'pg-gr',
    text: 'daycare.mysteryOffer',
    progress: null,
  },
  incubating: {
    tag: 'daycare.incubating',
    style: 'pg-gold',
    text: 'daycare.mysteryNext',
    progress: 'daycare.forHatching',
  },
  ready: {
    tag: 'daycare.eggReady',
    style: 'pg-gr',
    text: 'daycare.mysteryNext',
    progress: 'daycare.readyToOpen',
  },
  waiting: {
    tag: 'daycare.mysteryMonday',
    style: '',
    text: 'daycare.mysteryWait',
    progress: null,
  },
  complete: {
    tag: 'daycare.mysteryComplete',
    style: '',
    text: 'daycare.mysteryNone',
    progress: null,
  },
};

/** The daycare: the places for couples and, for each, how its egg goes, and the mystery egg */
@Component({
  selector: 'app-daycare',
  templateUrl: './daycare.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    NgOptimizedImage,
    NgTemplateOutlet,
    ScreenComponent,
    PgIconComponent,
    ConfirmDialogComponent,
    ChoosePairComponent,
    HatchDialogComponent,
  ],
  host: { '(document:visibilitychange)': 'onVisibilityChange()' },
})
export class DaycareComponent {
  protected readonly daycare = inject(DaycareStore);
  protected readonly authStore = inject(AuthStore);
  private readonly pokemonStore = inject(PokemonStore);
  private readonly toasts = inject(ToastService);
  private readonly language = inject(LanguageService);
  private readonly sound = inject(SoundService);

  protected readonly tags = TAGS;
  protected readonly progressKeys = PROGRESS;
  protected readonly mysteryLooks = MYSTERY;

  /** While the server answers */
  protected readonly busy = signal(false);
  protected readonly choosing = signal(false);
  /** The couple asked about before taking it back, which loses its egg */
  protected readonly leaving = signal<DaycarePair | null>(null);
  /**
   * The couple whose egg is being opened, as it was: it starts over once it is. `mystery` for the
   * mystery egg
   */
  protected readonly opening = signal<DaycarePair | 'mystery' | null>(null);

  protected readonly places = computed((): Place[] => {
    const state = this.daycare.daycare();
    if (!state) {
      return [];
    }
    return Array.from({ length: state.maxSlots }, (_, index): Place => {
      const slot = index + 1;
      const pair = state.pairs.find((one) => one.slot === slot);
      if (pair) {
        return { slot, kind: 'couple', pair };
      }
      return { slot, kind: slot <= state.slots ? 'free' : 'locked' };
    });
  });

  private readonly names = computed(
    () => new Map(this.pokemonStore.pokemons().map(({ id, displayName }) => [id, displayName])),
  );

  constructor() {
    this.daycare.show();
    // A battle against a friend is fought over the page: its win counts for the eggs
    const battles = inject(FriendBattleStore);
    let fighting = false;
    effect(() => {
      const inside = battles.inside();
      if (fighting && !inside) {
        untracked(() => void this.daycare.load());
      }
      fighting = inside;
    });
  }

  /** A battle may have been won in another tab */
  protected onVisibilityChange(): void {
    if (document.visibilityState === 'visible') {
      void this.daycare.load();
    }
  }

  /** The context of a template has no type */
  protected asStage(stage: string): DaycareStage {
    return stage as DaycareStage;
  }

  protected nameOf(parent: { pokemonId: number; nickname: string | null }): string {
    return parent.nickname ?? this.names().get(parent.pokemonId) ?? `#${parent.pokemonId}`;
  }

  protected sprite(parent: { pokemonId: number; shiny: boolean }): string {
    return parent.shiny ? shinySpriteUrl(parent.pokemonId) : spriteUrl(parent.pokemonId);
  }

  protected retry(): void {
    void this.daycare.load();
  }

  protected choose(): void {
    this.sound.play('open');
    this.choosing.set(true);
  }

  protected async leave(copyIds: [number, number]): Promise<void> {
    this.choosing.set(false);
    this.busy.set(true);
    if (await this.daycare.leave(copyIds)) {
      this.fail('daycare.leaveFailed');
    } else {
      this.sound.play('place');
    }
    this.busy.set(false);
  }

  /** With no egg yet nothing is lost, so the couple comes back at once */
  protected askToTakeBack(pair: DaycarePair): void {
    if (pair.stage === 'breeding') {
      void this.takeBack(pair);
    } else {
      this.leaving.set(pair);
    }
  }

  protected async takeBack(pair: DaycarePair): Promise<void> {
    this.leaving.set(null);
    this.busy.set(true);
    if (await this.daycare.takeBack(pair.id)) {
      this.fail('daycare.takeBackFailed');
    } else {
      this.sound.play('withdraw');
    }
    this.busy.set(false);
  }

  protected async takeMysteryEgg(): Promise<void> {
    this.busy.set(true);
    if (await this.daycare.takeMysteryEgg()) {
      this.fail('daycare.mysteryFailed');
    } else {
      this.sound.play('place');
    }
    this.busy.set(false);
  }

  /** The dialog asks for the couple, none for the mystery egg */
  protected pairOf(opening: DaycarePair | 'mystery'): DaycarePair | null {
    return opening === 'mystery' ? null : opening;
  }

  protected open(pair: DaycarePair | 'mystery'): void {
    this.sound.play('open');
    this.opening.set(pair);
  }

  private fail(key: TranslationKey): void {
    this.sound.play('wrong');
    this.toasts.error(this.language.translate(key));
  }
}
