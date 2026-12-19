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
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { BattleAction, BattleMember, BattleMode } from '../models/battle.model';
import { BattleService } from '../services/battle.service';
import { LanguageService } from '../services/language.service';
import { BattleAnimationsService } from '../shared/BattleAnimations/battle-animations.service';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { ToastService } from '../shared/Toast/toast.service';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { AuthStore } from '../store/auth.store';
import { BattleStore } from '../store/battle.store';
import { BattleDirector, COINS } from './battle-director';
import { BattleMenuComponent } from './battle-menu';
import { BALL_URL, battleSprite } from './battle-view';
import { EvolutionLayerComponent } from './evolution-layer';
import { HpBoxComponent } from './hp-box';
import { ResultCardComponent } from './result-card';
import { StatsCardComponent } from './stats-card';
import { TeamDialogComponent } from './team-dialog';

/** Size of the arena of the design, which shrinks to fit smaller screens */
const SIZES = { desktop: { width: 652, height: 624 }, phone: { width: 374, height: 530 } };

/** Transform only changes what is seen */
function spriteOf(member: BattleMember, back = false): string {
  const { pokemonId, shiny } = member.transformedInto ?? member;
  return battleSprite(pokemonId, { back, shiny });
}

/** The battle screen, reached by URL: `/battle?mode=story|arcade` */
@Component({
  selector: 'app-battle',
  templateUrl: './battle.component.html',
  styleUrls: [
    './battle.component.scss',
    '../Minigames/RoundEnd/round-end.scss',
    '../Minigames/minigame-fx.scss',
  ],
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [BattleDirector],
  imports: [
    ScreenComponent,
    TranslatePipe,
    HpBoxComponent,
    BattleMenuComponent,
    TeamDialogComponent,
    StatsCardComponent,
    ResultCardComponent,
    EvolutionLayerComponent,
  ],
})
export class BattleComponent {
  protected readonly authStore = inject(AuthStore);
  protected readonly store = inject(BattleStore);
  protected readonly director = inject(BattleDirector);
  protected readonly language = inject(LanguageService);
  private readonly service = inject(BattleService);
  private readonly toasts = inject(ToastService);
  private readonly changes = inject(ChangeDetectorRef);
  private readonly router = inject(Router);

  private readonly mode: BattleMode =
    inject(ActivatedRoute).snapshot.queryParamMap.get('mode') === 'arcade' ? 'arcade' : 'story';
  protected readonly phone = inject(PHONE_SCREEN)();
  protected readonly size = this.phone ? SIZES.phone : SIZES.desktop;
  protected readonly ball = BALL_URL;
  protected readonly coins = Array.from({ length: COINS }, (_, index) => index);
  protected readonly anchors = [0, 1, 2];
  protected readonly scale = signal(1);
  private readonly fit = viewChild<ElementRef<HTMLElement>>('fit');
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
      playerImage: spriteOf(player, true),
      rivalImage: spriteOf(rival),
    };
  });

  constructor() {
    // The animations are heavy, so they are asked for before the first move
    void inject(BattleAnimationsService).load();
    let started = false;
    effect(() => {
      if (this.authStore.isLoggedIn() && !started) {
        started = true;
        untracked(() => void this.start());
      }
    });

    let observer: ResizeObserver | null = null;
    effect(() => {
      const element = this.fit()?.nativeElement;
      observer?.disconnect();
      if (element && typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(([{ contentRect }]) => {
          const { width, height } = this.size;
          this.scale.set(Math.min(1, contentRect.width / width, contentRect.height / height) || 1);
        });
        observer.observe(element);
      }
    });

    inject(DestroyRef).onDestroy(() => {
      observer?.disconnect();
      this.director.destroy();
    });
  }

  protected teamNames(): string[] {
    return this.director.shown()!.player.members.map((member) => this.director.name(member));
  }

  protected async start(): Promise<void> {
    this.director.shown.set(null);
    const [battle, names] = await Promise.all([
      this.store.start(this.mode),
      // Without PokeAPI the species are told by their number
      firstValueFrom(this.service.names()).catch(() => new Map<number, string>()),
    ]);
    if (!battle) {
      return;
    }
    this.director.names = names;
    this.director.attach(this.root().nativeElement, () => this.changes.detectChanges());
    await this.director.intro(battle);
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
    if (answer) {
      await this.director.playTurn(answer);
    } else if (this.store.error() === 'failed') {
      // The same battle stays, to try again: starting another one would lose the streak
      this.store.clearError();
      this.toasts.error(this.language.translate('battleErrors.failed'));
      await this.director.ready();
    }
  }
}
