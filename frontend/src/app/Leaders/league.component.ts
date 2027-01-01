import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { loadHeldItems } from '../catalog/held-items';
import { TranslationKey } from '../i18n/translations';
import { PokemonCopy } from '../models/capture.model';
import { difficultyQuery, pageDifficulty, withDifficulty } from '../services/gym-difficulty';
import { LanguageService } from '../services/language.service';
import { ConfirmDialogComponent } from '../shared/ConfirmDialog/confirm-dialog';
import { EmptyStateComponent } from '../shared/EmptyState/empty-state';
import { MiniSpriteComponent } from '../shared/Friends/Trades/mini-sprite';
import { SpeciesNames } from '../shared/Friends/Trades/trade-names';
import { HeldItemNames } from '../shared/HeldItems/held-item-names';
import { LeaderAvatarComponent } from '../shared/LeaderSprite/leader-avatar';
import { LeaderSpriteComponent } from '../shared/LeaderSprite/leader-sprite';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { CALM_MOTION } from '../shared/reduced-motion';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { PageClock } from '../shared/Standby/page-clock';
import { sameItem } from '../shared/TeamPicker/team-rules';
import { ToastService } from '../shared/Toast/toast.service';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { TypeLabelComponent } from '../shared/TypeLabel/type-label';
import { rivalColor } from '../shared/TypeLabel/type-style';
import { SoundService } from '../sound/sound.service';
import { AuthStore } from '../store/auth.store';
import { CaptureStore } from '../store/capture.store';
import { GymStore, LEAGUE_ID } from '../store/gym.store';
import { HeldItemStore } from '../store/held-item.store';
import { leagueFace } from '../Trainer/catalog/rivals';

/** How long each rival takes to come out, and the last one stays before going on, in milliseconds */
const DRAW_MS = 850;
const DRAWN_MS = 1100;

/** What stops the next battle, and where it can be put right */
type Problem = { text: string; link?: string; linkLabel?: TranslationKey };

/**
 * The Elite Four and the Champion, at /leaders/league: the draw of the five rivals, how far the player
 * is between battles and, after a defeat, who won. The rivals are drawn by the server when it is
 * entered or lost, so the draw is only seen once: after a reload there is just the progress.
 */
@Component({
  selector: 'app-league',
  templateUrl: './league.component.html',
  styleUrl: './league.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ConfirmDialogComponent,
    EmptyStateComponent,
    LeaderAvatarComponent,
    LeaderSpriteComponent,
    MiniSpriteComponent,
    PgIconComponent,
    RouterLink,
    ScreenComponent,
    TranslatePipe,
    TypeLabelComponent,
  ],
})
export class LeagueComponent {
  protected readonly authStore = inject(AuthStore);
  protected readonly store = inject(GymStore);
  protected readonly phone = inject(PHONE_SCREEN);
  private readonly captures = inject(CaptureStore);
  private readonly heldItems = inject(HeldItemStore);
  private readonly names = inject(SpeciesNames);
  private readonly items = inject(HeldItemNames);
  private readonly language = inject(LanguageService);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);
  private readonly sound = inject(SoundService);
  private readonly clock = inject(PageClock);
  private readonly calm = inject(CALM_MOTION);

  protected readonly difficulty = pageDifficulty();
  protected readonly query = computed(() => difficultyQuery(this.difficulty()));

  protected readonly run = computed(() => this.store.league(this.difficulty())?.run ?? null);
  protected readonly view = computed((): 'lost' | 'draw' | 'progress' | null => {
    if (this.store.loss(this.difficulty())) {
      return 'lost';
    }
    return this.run() && (this.store.drawn(this.difficulty()) ? 'draw' : 'progress');
  });
  /** How many of the rivals have come out of the draw */
  private readonly out = signal(0);

  protected readonly cards = computed(() => {
    const view = this.view();
    const loss = this.store.loss(this.difficulty());
    const rivals = loss?.rivals ?? this.run()?.rivals ?? [];
    const now = loss?.by ?? this.run()?.wins ?? 0;
    const text = this.language.translate.bind(this.language);
    return rivals.map((rival, index) => {
      const face = leagueFace(rival);
      const drawn = view !== 'draw' || index < this.out();
      const current = view !== 'draw' && index === now;
      return {
        number: index + 1,
        champion: rival.champion,
        drawn,
        /** It is the one coming out */
        drawing: !drawn && index === this.out(),
        current,
        beaten: view !== 'draw' && index < now,
        face,
        name: face.name[this.language.language()],
        title: !rival.champion
          ? text('league.eliteNumber', { number: index + 1 })
          : text(drawn && face.woman ? 'league.championF' : 'league.champion'),
        type: rival.type,
        region: `regions.${rival.region}` as TranslationKey,
        color: `linear-gradient(180deg, color-mix(in srgb, ${rivalColor(rival.type)} 55%, #fff), ${rivalColor(rival.type)})`,
        tag: this.tagOf(view, index - now, !!face.woman),
      };
    });
  });

  /** Under the title: how it goes, in fewer words on a phone */
  protected readonly subtitle = computed(() => {
    const phone = this.phone();
    const text = this.language.translate.bind(this.language);
    switch (this.view()) {
      case 'lost':
        return text('battleLeader.lostTo', {
          name: this.cards()[this.store.loss(this.difficulty())!.by].name.toLocaleUpperCase(),
        });
      case 'draw':
        return text(phone ? 'league.drawPhone' : 'league.drawIntro');
      case 'progress':
        return text(phone ? 'league.progressPhone' : 'league.progressText', {
          count: this.run()!.wins,
        });
      default:
        return '';
    }
  });

  /** How the team is, over the button */
  protected readonly note = computed(() => {
    const { battle = false, wins = 0 } = this.run() ?? {};
    return battle
      ? this.language.translate('league.battleWaits', { name: this.cards()[wins].name })
      : this.language.translate(wins ? 'league.recovered' : 'league.ready');
  });
  protected readonly problem = computed((): Problem | null => {
    const run = this.run();
    const text = this.language.translate.bind(this.language);
    switch (run?.blocked) {
      case 'COPY_GONE':
        return { text: text('league.gone') };
      case 'COPY_WORKING':
        if (run.team.find((copy) => copy.teamSlot === null && copy.working)?.atDaycare) {
          return {
            text: text('league.atDaycare', { name: this.nameOf(run.team, 'working') }),
            link: '/idle/daycare',
            linkLabel: 'league.toDaycare',
          };
        }
        return {
          text: text('league.working', { name: this.nameOf(run.team, 'working') }),
          link: '/idle/farm',
          linkLabel: 'league.toFarm',
        };
      case 'COPY_RESERVED':
        return { text: text('league.reserved', { name: this.nameOf(run.team, 'reserved') }) };
      case 'ITEM_REPEATED': {
        const [first, second] = sameItem(run.team) ?? run.team;
        return {
          text: text('league.itemRepeated', {
            first: this.copyName(first),
            second: this.copyName(second),
            item: this.items.item(first.heldItem ?? ''),
          }),
          link: '/box',
          linkLabel: 'league.toBox',
        };
      }
      default:
        return null;
    }
  });

  /** The question before leaving the league is on screen */
  protected readonly asking = signal(false);
  private readonly leaving = signal(false);
  protected readonly leaveText = computed(() => {
    const { battle = false, wins = 0 } = this.run() ?? {};
    return this.language.translate(battle ? 'league.leaveRunHalfway' : 'league.leaveRunText', {
      count: wins,
    });
  });

  constructor() {
    this.store.see(LEAGUE_ID, this.difficulty());
    effect(() => {
      if (this.authStore.isLoggedIn()) {
        untracked(() => void this.store.load());
      }
    });
    effect(() => {
      const league = this.store.league(this.difficulty());
      if (league && !this.view()) {
        const page = withDifficulty(
          league.open ? '/leaders/league/team' : '/leaders',
          this.difficulty(),
        );
        untracked(() => void this.router.navigateByUrl(page, { replaceUrl: true }));
      }
    });
    effect(() => {
      if (this.run()?.blocked === 'ITEM_REPEATED') {
        void loadHeldItems().catch(() => []);
      }
    });

    let stop: (() => void) | undefined;
    const next = () => {
      const left = this.cards().length - this.out();
      stop = this.clock.after(left ? DRAW_MS : DRAWN_MS, () => {
        if (!left) {
          this.store.drawSeen(this.difficulty());
          return;
        }
        this.out.update((out) => out + 1);
        this.sound.play(left === 1 ? 'record' : 'stamp');
        next();
      });
    };
    effect(() => {
      const drawing = this.view() === 'draw';
      untracked(() => {
        stop?.();
        this.out.set(0);
        if (drawing && this.calm()) {
          this.store.drawSeen(this.difficulty());
        } else if (drawing) {
          next();
        }
      });
    });
    inject(DestroyRef).onDestroy(() => {
      stop?.();
      // Left halfway, it is not told again
      if (this.view() === 'draw') {
        this.store.drawSeen(this.difficulty());
      }
    });
  }

  private tagOf(
    view: string | null,
    place: number,
    woman: boolean,
  ): { label: TranslationKey; look: string } | null {
    if (view === 'draw' || place > 0) {
      return null;
    }
    if (place < 0) {
      return { label: woman ? 'league.beatenF' : 'league.beaten', look: 'pg-gr' };
    }
    return view === 'lost'
      ? { label: 'league.beatYou', look: 'pg-rd' }
      : { label: 'league.next', look: 'pg-gold' };
  }

  private copyName(copy: PokemonCopy): string {
    return copy.nickname || this.names.of(copy.pokemonId);
  }

  /** Who is busy: those of the team can always fight */
  private nameOf(team: PokemonCopy[], state: 'working' | 'reserved'): string {
    const busy = team.find((copy) => copy[state] && copy.teamSlot === null);
    return busy ? this.copyName(busy) : '';
  }

  /** Out of the defeat, to the draw after it */
  protected redraw(): void {
    this.store.drawAgain(this.difficulty());
  }

  protected skip(): void {
    this.store.drawSeen(this.difficulty());
  }

  protected async leave(): Promise<void> {
    if (this.leaving()) {
      return;
    }
    this.leaving.set(true);
    const fighting = !!this.run()?.battle;
    // Without a league, this page leads to choose another team
    const left = await this.store.leaveLeague(this.difficulty());
    this.leaving.set(false);
    this.asking.set(false);
    if (!left) {
      this.toasts.error(this.language.translate('league.failed'));
    } else if (fighting) {
      // The berries eaten in the battle halfway
      this.captures.reloadCopies();
      void this.heldItems.refresh();
    }
  }
}
