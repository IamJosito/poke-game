import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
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
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { loadCatalog } from '../../catalog/pokedex-catalog';
import { Battle, BattleAction, TurnResponse } from '../../models/battle.model';
import { BattleService } from '../../services/battle.service';
import { LanguageService } from '../../services/language.service';
import { BattleAnimationsService } from '../../shared/BattleAnimations/battle-animations.service';
import { CanLeave, PageLeaveService } from '../../shared/can-leave.guard';
import { CONFETTI } from '../../shared/Feedback/effects-tokens';
import { FeedbackService } from '../../shared/Feedback/feedback.service';
import { playAt } from '../../shared/game-speed';
import { GameFrameComponent } from '../../shared/GameFrame/game-frame';
import { PgIconComponent } from '../../shared/PgIcon/pg-icon';
import { PHONE_SCREEN } from '../../shared/phone-screen';
import { ScreenComponent } from '../../shared/Screen/screen.component';
import { overPage } from '../../shared/Standby/over-page';
import { PageClock } from '../../shared/Standby/page-clock';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { BattleStore } from '../../store/battle.store';
import { CaptureStore } from '../../store/capture.store';
import { FriendBattleStore, ToldBattle } from '../../store/friend-battle.store';
import { BattleDirector } from '../battle-director';
import { BattleMenuComponent } from '../battle-menu';
import { BattlePanelComponent } from '../battle-panel';
import { BattleSayComponent } from '../battle-say';
import { BattleSceneComponent } from '../battle-scene';
import { likelyAbilities, likelyMoves, speciesOf } from '../battle-view';
import { LeaveDialogComponent } from '../leave-dialog';
import { SpeedSelectorComponent } from '../speed-selector';
import { TeamDialogComponent } from '../team-dialog';
import { FriendResultComponent } from './friend-result';
import { TeamExperienceComponent } from '../team-experience';
import { TurnTimerComponent } from './turn-timer';

/** What was told, as the director plays it */
function battleOf({ room, version, friend, view, chosen, forfeit }: ToldBattle): Battle {
  return {
    ...view,
    id: room,
    mode: 'friend',
    version,
    canFlee: false,
    streak: 0,
    runWins: 0,
    friend: friend.username,
    choosing: view.phase === 'ENDED' || (view.choosing && !chosen),
    forfeit,
  };
}

/** How long the way out waits for the server to say how a battle given up ended */
const END_WAIT = 2000;

/** The end of a battle, or any other turn, with what it gave as the other battles tell it */
function answerOf({ events, view, gains }: ToldBattle, battle: Battle): TurnResponse {
  const told = events ?? [];
  if (!gains) {
    return { events: told, battle };
  }
  const { money, reputation, wallet, standing, camp } = gains;
  return {
    events: view.outcome === 'WON' ? [...told, { type: 'rewards', money, reputation }] : told,
    battle,
    wallet,
    reputation: standing,
    ...(camp ? { camp } : {}),
  };
}

/** The confetti of the page, on a canvas of the battle, as the one of the page is under it */
function confettiOver() {
  const page = inject(CONFETTI, { skipSelf: true });
  const host: HTMLElement = inject(ElementRef).nativeElement;
  const canvas = () => host.querySelector<HTMLCanvasElement>('.fb-sparks') ?? undefined;
  inject(DestroyRef).onDestroy(() => {
    const own = canvas();
    if (own) {
      page.clear(own);
    }
  });
  return { ...page, fire: ((options) => page.fire(options, canvas())) as typeof page.fire };
}

/**
 * A battle against a friend who is there. It is not a route: it goes over the page, which waits as
 * it was and is there again on leaving. The server plays it: each thing it tells is shown in order,
 * with the same director as the other battles, and what is chosen is only sent.
 */
@Component({
  selector: 'app-friend-battle',
  templateUrl: './friend-battle.html',
  styleUrls: [
    '../battle.component.scss',
    '../battle-parts.scss',
    '../../Minigames/minigame-fx.scss',
    './friend-battle.scss',
  ],
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BattleMenuComponent,
    BattlePanelComponent,
    BattleSayComponent,
    BattleSceneComponent,
    FriendResultComponent,
    TeamExperienceComponent,
    GameFrameComponent,
    LeaveDialogComponent,
    NgTemplateOutlet,
    PgIconComponent,
    ScreenComponent,
    SpeedSelectorComponent,
    TeamDialogComponent,
    TranslatePipe,
    TurnTimerComponent,
  ],
  providers: [
    // The clock of the page stops; what is in here goes on
    PageClock,
    { provide: CONFETTI, useFactory: confettiOver },
    FeedbackService,
    BattleAnimationsService,
    BattleDirector,
  ],
})
export class FriendBattleComponent implements CanLeave {
  protected readonly store = inject(FriendBattleStore);
  /** Only for the speed, which is the one of all the battles */
  protected readonly battles = inject(BattleStore);
  protected readonly director = inject(BattleDirector);
  protected readonly language = inject(LanguageService);
  private readonly service = inject(BattleService);
  private readonly animations = inject(BattleAnimationsService);
  private readonly captures = inject(CaptureStore);
  private readonly changes = inject(ChangeDetectorRef);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  protected readonly phone = inject(PHONE_SCREEN)();
  protected readonly anchors = [0, 1, 2];

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly root = viewChild.required<ElementRef<HTMLElement>>('root');

  /** The last thing told, which the screen may be still on its way to */
  protected readonly turn = computed(() => this.store.told().at(-1) ?? null);
  protected readonly gains = computed(() => this.turn()?.gains ?? null);
  protected readonly over = computed(() => this.turn()?.view.phase === 'ENDED');
  protected readonly friend = computed(() => this.store.waiting()?.friend.username ?? '');
  protected readonly mode = computed(() => this.store.waiting()?.mode ?? 'normal');
  protected readonly subtitle = computed(() =>
    this.language.translate(this.mode() === 'even' ? 'friendBattle.even' : 'friendBattle.normal', {
      name: this.friend(),
    }),
  );
  protected readonly view = computed(() => {
    const battle = this.director.shown();
    return battle
      ? {
          battle,
          player: battle.player.members[battle.player.active],
          rival: battle.rival.members[battle.rival.active],
        }
      : null;
  });
  protected readonly teamNames = computed(
    () => this.view()?.battle.player.members.map((member) => this.director.trueName(member)) ?? [],
  );
  /** Someone has to come out: there is no way back from choosing who */
  protected readonly replacing = computed(() => {
    const battle = this.director.shown();
    return battle?.phase === 'REPLACING' && battle.choosing !== false;
  });

  /** True while the warning asks whether to give the battle up */
  protected readonly leaving = signal(false);
  /** Where a link pressed in the middle of the battle goes */
  private heading: string | null = null;
  private gaveUp = false;
  private playing: Promise<void> = Promise.resolve();
  private heard = 0;
  /** The version on screen; 0 before the battle has begun */
  private version = 0;
  private gone = false;
  /** What the battle gave is in the wallet and the Boxes on screen */
  private settled = false;
  private ended: () => void = () => undefined;

  constructor() {
    overPage(this.dialog, () => this.leave());

    // One after another: the friend, or the time, may be faster than the screen
    effect(() => {
      const told = this.store.told();
      untracked(() => {
        for (const battle of told.slice(this.heard)) {
          this.after(() => this.show(battle));
        }
        this.heard = told.length;
        if (this.over()) {
          this.ended();
        }
      });
    });
    // What was chosen could not be: it is asked again
    effect(() => {
      if (this.store.refused()) {
        untracked(() => this.after(() => this.askAgain()));
      }
    });
    // Once the page waits, which keeps the speed it had
    const held = signal(false);
    afterNextRender(() => held.set(true));
    effect(() => {
      if (held()) {
        playAt(this.battles.speed());
      }
    });

    const unregister = inject(PageLeaveService).register(this);
    const follow = (event: MouseEvent) => this.onLink(event);
    effect((onCleanup) => {
      const dialog = this.dialog().nativeElement;
      dialog.addEventListener('click', follow, { capture: true });
      onCleanup(() => dialog.removeEventListener('click', follow, { capture: true }));
    });
    inject(DestroyRef).onDestroy(() => {
      this.gone = true;
      unregister();
      this.takeGains();
      this.director.destroy();
    });
  }

  /** Once what is being shown is over */
  private after(step: () => Promise<void>): void {
    this.playing = this.playing.then(() => (this.gone ? undefined : step()));
  }

  /** What the battle gave, unless its end was seen, which has already taken it */
  private takeGains(): void {
    const last = this.turn();
    if (this.settled || !last) {
      return;
    }
    if (last.gains) {
      this.battles.settle(answerOf(last, battleOf(last)));
    } else {
      // It ends without this tab, and the experience is saved all the same
      this.captures.reloadCopies();
    }
  }

  /** What was chosen was refused or never arrived */
  private async askAgain(): Promise<void> {
    if (this.director.busy() && this.director.shown()?.choosing) {
      await this.director.ready();
    }
  }

  private async show(told: ToldBattle): Promise<void> {
    const battle = battleOf(told);
    const before = this.version;
    this.version = told.version;
    if (before === 0) {
      await this.open(battle);
      if (told.version === 1 && told.events && !this.gone) {
        await this.director.intro({ ...battle, events: told.events });
        return;
      }
    } else if (told.events && told.version === before + 1) {
      await this.director.playTurn(answerOf(told, battle));
      this.settled ||= !this.gone && this.over();
      return;
    } else if (told.version === before) {
      // Back from a cut in which nothing happened, but what was chosen may have been lost
      if (battle.choosing) {
        await this.askAgain();
      }
      return;
    }
    if (!this.gone) {
      if (told.gains) {
        // Back when it was over: there is nothing to play
        this.takeGains();
        this.settled = true;
      }
      await this.director.resume(battle, 0);
    }
  }

  private async open(battle: Battle): Promise<void> {
    // Without PokeAPI the species are told by their number
    this.director.names = await firstValueFrom(this.service.names()).catch(
      () => new Map<number, string>(),
    );
    void loadCatalog(speciesOf(battle))
      .then((catalog) =>
        this.animations.prepare(
          likelyMoves(battle, catalog),
          likelyAbilities(battle, catalog),
          // Whether the friend has any is not told
          true,
        ),
      )
      // Without it they are fetched as they are used
      .catch(() => undefined);
    this.director.attach(this.root().nativeElement, () => this.changes.detectChanges());
  }

  protected act(action: BattleAction): void {
    if (this.director.busy() || !this.store.connected()) {
      return;
    }
    this.director.waitForFriend();
    this.store.act(this.version, action);
  }

  /** The way out: at once when it is over, and otherwise only by giving it up. True when it is left */
  protected leave(): boolean {
    if (this.over() || this.gaveUp) {
      this.store.leave();
      return true;
    }
    this.leaving.set(true);
    return false;
  }

  /** Asked by what takes the player elsewhere without a link, like logging out */
  canLeave(): boolean {
    return this.leave();
  }

  protected stay(): void {
    this.leaving.set(false);
    this.heading = null;
  }

  /** The defeat is seen before leaving, unless the player was going somewhere */
  protected abandon(): void {
    const { heading } = this;
    this.leaving.set(false);
    this.store.forfeit();
    if (!this.turn()) {
      // It had not begun: there is no defeat to see
      this.gaveUp = true;
      this.store.leave();
    }
    if (heading !== null) {
      this.gaveUp = true;
      void this.followTo(heading);
    }
  }

  /** The end is heard before going, so the page that opens has what the battle left */
  private async followTo(url: string): Promise<void> {
    await new Promise<void>((resolve) => {
      if (this.over()) {
        resolve();
      }
      this.ended = resolve;
      setTimeout(resolve, END_WAIT);
    });
    // Which leaves the battle on its way
    await this.router.navigateByUrl(url);
  }

  protected onEscape(event: Event): void {
    // Only its own: the event of a dialog opened over it bubbles up in some browsers
    if (event.target === event.currentTarget) {
      event.preventDefault();
      this.leave();
    }
  }

  /** The links of the menu and the title bar ask first, and go once the battle is given up */
  private onLink(event: MouseEvent): void {
    const link = (event.target as Element).closest?.('a[href]');
    if (!link || this.over()) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.heading = link.getAttribute('href');
    this.leave();
  }
}
