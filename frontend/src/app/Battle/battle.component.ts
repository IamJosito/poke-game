import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
  ViewEncapsulation,
} from '@angular/core';
import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { loadHeldItems } from '../catalog/held-items';
import { loadCatalog } from '../catalog/pokedex-catalog';
import {
  BattleAction,
  BattleMember,
  BattleMode,
  EatenBerry,
  WonRare,
} from '../models/battle.model';
import { BattleService } from '../services/battle.service';
import { LanguageService } from '../services/language.service';
import { BattleAnimationsService } from '../shared/BattleAnimations/battle-animations.service';
import { CanLeave, PageLeaveService } from '../shared/can-leave.guard';
import { playAt } from '../shared/game-speed';
import { GameFrameComponent } from '../shared/GameFrame/game-frame';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { PageClock } from '../shared/Standby/page-clock';
import { ToastService } from '../shared/Toast/toast.service';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { AuthStore } from '../store/auth.store';
import { BattleStore } from '../store/battle.store';
import { BattleDirector, COINS } from './battle-director';
import { BattleMenuComponent } from './battle-menu';
import { BattlePanelComponent } from './battle-panel';
import { BattleRaresComponent } from './battle-rares';
import { BattleSayComponent } from './battle-say';
import { BattleSceneComponent } from './battle-scene';
import { likelyAbilities, likelyMoves, speciesOf } from './battle-view';
import { LeaveDialogComponent } from './leave-dialog';
import { ResultCardComponent } from './result-card';
import { SpeedSelectorComponent } from './speed-selector';
import { StatsCardComponent } from './stats-card';
import { TeamDialogComponent } from './team-dialog';

/**
 * Kept while a battle is being played. Leaving the screen removes it, so finding it means the page
 * was reloaded halfway
 */
export const ONGOING_KEY = 'pokegame.battle';

type Ongoing = { mode: BattleMode; gained: number };

/** The battle screen, reached by URL: `/battle?mode=story|arcade` */
@Component({
  selector: 'app-battle',
  templateUrl: './battle.component.html',
  styleUrls: [
    './battle.component.scss',
    './battle-parts.scss',
    '../Minigames/RoundEnd/round-end.scss',
    '../Minigames/minigame-fx.scss',
  ],
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [BattleDirector],
  imports: [
    ScreenComponent,
    GameFrameComponent,
    PgIconComponent,
    NgTemplateOutlet,
    RouterLink,
    TranslatePipe,
    BattleSceneComponent,
    BattleMenuComponent,
    BattlePanelComponent,
    BattleRaresComponent,
    BattleSayComponent,
    TeamDialogComponent,
    StatsCardComponent,
    ResultCardComponent,
    LeaveDialogComponent,
    SpeedSelectorComponent,
  ],
})
export class BattleComponent implements CanLeave {
  protected readonly authStore = inject(AuthStore);
  protected readonly store = inject(BattleStore);
  protected readonly director = inject(BattleDirector);
  protected readonly language = inject(LanguageService);
  private readonly service = inject(BattleService);
  private readonly animations = inject(BattleAnimationsService);
  private readonly toasts = inject(ToastService);
  private readonly changes = inject(ChangeDetectorRef);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly clock = inject(PageClock);

  private readonly mode: BattleMode =
    inject(ActivatedRoute).snapshot.queryParamMap.get('mode') === 'arcade' ? 'arcade' : 'story';
  protected readonly phone = inject(PHONE_SCREEN)();
  /** Where the way out goes: the minigames of the mode it was played from */
  protected readonly exitLink = this.mode === 'arcade' ? '/arcade' : '/minigames';
  protected readonly coins = Array.from({ length: COINS }, (_, index) => index);
  protected readonly anchors = [0, 1, 2];
  /** True while the warning asks whether to give the battle up */
  protected readonly leaving = signal(false);
  /** The rare items the battle has left, once its result has been told */
  protected readonly raresShown = signal(false);
  protected readonly wonRare = signal<WonRare | undefined>(undefined);
  private leaveAnswer: { promise: Promise<boolean>; resolve: (left: boolean) => void } | null =
    null;
  private abandoned = false;
  /** The experience won so far, which a reload must not lose */
  private gained = 0;
  private readonly root = viewChild.required<ElementRef<HTMLElement>>('root');

  protected readonly view = computed(() => {
    const battle = this.director.shown();
    if (!battle) {
      return null;
    }
    const player = battle.player.members[battle.player.active];
    const rival = battle.rival.members[battle.rival.active];
    const ending: 'again' | 'next' | 'arcade' =
      battle.mode !== 'arcade' ? 'again' : battle.outcome === 'WON' ? 'next' : 'arcade';
    return {
      battle,
      ending,
      player,
      rival,
    };
  });

  /** Under the title of a wide screen: who is fought and how long the series is */
  protected readonly subtitle = computed(() => {
    const battle = this.director.shown();
    if (!battle) {
      return null;
    }
    if (battle.mode === 'arcade') {
      return `${this.language.translate('battle.run')} ×${battle.runWins}`;
    }
    if (!battle.trainer) {
      return null;
    }
    const trainer = this.director
      .trainerLabel()
      .toLocaleLowerCase(this.language.language())
      .replace(/(^|\s)\S/g, (letter) => letter.toLocaleUpperCase(this.language.language()));
    return `${this.language.translate('battle.versus', { trainer })} · ${this.language.translate('battle.streak')} ×${battle.streak}`;
  });

  constructor() {
    let started = false;
    effect(() => {
      if (this.authStore.isLoggedIn() && !started) {
        started = true;
        untracked(() => void this.start());
      }
    });

    // While the page waits, the speed is that of what is over it
    effect(() => {
      if (!this.clock.paused()) {
        playAt(this.store.speed());
      }
    });
    const unregister = inject(PageLeaveService).register(this);

    inject(DestroyRef).onDestroy(() => {
      this.director.destroy();
      unregister();
      playAt(1);
      this.forget();
      this.answerLeave(false);
    });
  }

  protected teamNames(): string[] {
    return this.director.shown()!.player.members.map((member) => this.director.name(member));
  }

  protected async start(): Promise<void> {
    this.director.shown.set(null);
    const ongoing = this.ongoing();
    this.gained = ongoing?.gained ?? 0;
    const [battle, names] = await Promise.all([
      ongoing ? this.store.resume(this.mode) : this.store.start(this.mode),
      // Without PokeAPI the species are told by their number
      firstValueFrom(this.service.names()).catch(() => new Map<number, string>()),
    ]);
    if (!battle) {
      // What was being played cannot be had back
      if (ongoing) {
        this.forget();
        void this.router.navigateByUrl('/');
      }
      return;
    }
    void loadCatalog(speciesOf(battle))
      .then((catalog) =>
        this.animations.prepare(
          likelyMoves(battle, catalog),
          likelyAbilities(battle, catalog),
          battle.player.members.some(({ heldItem }) => heldItem),
        ),
      )
      // Without it they are fetched as they are used
      .catch(() => undefined);
    this.director.names = names;
    this.director.attach(this.root().nativeElement, () => this.changes.detectChanges());
    this.remember();
    // It may have come back to a page that waits under something else, as after a reload
    if (this.clock.paused()) {
      await new Promise<void>((resolve) => this.clock.after(0, resolve));
    }
    if (ongoing) {
      await this.director.resume(battle, this.gained);
    } else {
      await this.director.intro(battle);
    }
  }

  /** Asked before going anywhere else: a battle that is not over is only left by choice */
  canLeave(): boolean | Promise<boolean> {
    const battle = this.store.battle();
    const playing =
      !this.abandoned &&
      this.authStore.isLoggedIn() &&
      this.store.error() !== 'gone' &&
      !!battle &&
      battle.phase !== 'ENDED';
    if (!playing) {
      return true;
    }
    if (!this.leaveAnswer) {
      let resolve!: (left: boolean) => void;
      const promise = new Promise<boolean>((done) => (resolve = done));
      this.leaveAnswer = { promise, resolve };
      this.leaving.set(true);
    }
    return this.leaveAnswer.promise;
  }

  protected stay(): void {
    this.answerLeave(false);
  }

  protected async abandon(): Promise<void> {
    // Kept, as the battle is gone with the answer
    const { shown } = this.director;
    const members = shown()?.player.members ?? [];
    const berries = await this.store.abandon();
    if (!berries) {
      this.toasts.error(this.language.translate('battleErrors.failed'));
      this.answerLeave(false);
      return;
    }
    this.abandoned = true;
    void this.tellBerries(berries, members);
    this.forget();
    // Nothing goes on behind what was opened
    this.director.destroy();
    this.answerLeave(true);
  }

  /** Where no result is shown, as after giving up or fleeing */
  private async tellBerries(berries: EatenBerry[], members: BattleMember[]): Promise<void> {
    // Their names are in it
    await loadHeldItems().catch(() => []);
    for (const eaten of berries) {
      const { key, params } = this.director.eatenBerry(eaten, members[eaten.index]);
      this.toasts.success(this.language.translate(key, params));
    }
  }

  private answerLeave(left: boolean): void {
    this.leaving.set(false);
    this.leaveAnswer?.resolve(left);
    this.leaveAnswer = null;
  }

  private ongoing(): Ongoing | null {
    const stored = this.document.defaultView?.sessionStorage?.getItem(ONGOING_KEY);
    const ongoing = stored ? (JSON.parse(stored) as Ongoing) : null;
    return ongoing?.mode === this.mode ? ongoing : null;
  }

  private remember(): void {
    const ongoing: Ongoing = { mode: this.mode, gained: this.gained };
    this.document.defaultView?.sessionStorage?.setItem(ONGOING_KEY, JSON.stringify(ongoing));
  }

  private forget(): void {
    this.document.defaultView?.sessionStorage?.removeItem(ONGOING_KEY);
  }

  /** «Abandon» and the way back: a battle that is not over asks before it goes */
  protected exit(): void {
    void this.router.navigateByUrl(this.exitLink);
  }

  /** A lost or fled Arcade series is over: back to the minigames, where its ranking is */
  protected leave(): void {
    void this.router.navigateByUrl('/arcade');
  }

  protected async act(action: BattleAction): Promise<void> {
    if (this.director.busy()) {
      return;
    }
    // Locked until what the answer tells has been played
    this.director.busy.set(true);
    this.director.party.set(false);
    this.director.menu.set('none');
    const answer = await this.store.turn(action);
    // Given up while the answer was on its way
    if (this.abandoned) {
      return;
    }
    if (answer) {
      this.gained += answer.events.reduce(
        (total, event) => total + (event.type === 'experience' ? event.amount : 0),
        0,
      );
      if (answer.battle.phase === 'ENDED') {
        this.forget();
      } else {
        this.remember();
      }
      await this.director.playTurn(answer);
      if (answer.rare && (answer.rare.won || answer.rare.choice)) {
        this.wonRare.set(answer.rare.won);
        this.raresShown.set(true);
      }
      if (answer.battle.outcome === 'FLED') {
        void this.tellBerries(answer.berries ?? [], answer.battle.player.members);
      }
    } else if (this.store.error() === 'gone') {
      // Nothing to come back to: what is asked next is a new battle
      this.forget();
    } else if (this.store.error() === 'failed') {
      // The same battle stays, to try again: starting another one would lose the streak
      this.store.clearError();
      this.toasts.error(this.language.translate('battleErrors.failed'));
      await this.director.ready();
    }
  }
}
