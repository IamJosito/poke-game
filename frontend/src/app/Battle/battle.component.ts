import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  linkedSignal,
  signal,
  untracked,
  viewChild,
  ViewEncapsulation,
} from '@angular/core';
import { DOCUMENT, Location, NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { loadHeldItems } from '../catalog/held-items';
import { loadCatalog, PokedexCatalog } from '../catalog/pokedex-catalog';
import {
  Battle,
  BattleAction,
  BattleMember,
  BattleMode,
  EatenBerry,
  ThrowName,
  TurnResponse,
  WonRare,
} from '../models/battle.model';
import { GymDifficulty } from '../models/gym.model';
import { TranslationKey } from '../i18n/translations';
import { TRAINING_STATS } from '../models/training.model';
import { BATTLE_THROW } from '../Minigames/CircleCatch/battle-target';
import { BallDefinition } from '../Minigames/CircleCatch/balls/ball.model';
import { CircleCatchComponent } from '../Minigames/CircleCatch/circle-catch';
import { rarityKey } from '../Minigames/rarity';
import { WildEncounter } from '../Minigames/wild-encounter';
import { BattleService } from '../services/battle.service';
import { difficultyQuery, withDifficulty } from '../services/gym-difficulty';
import { LanguageService } from '../services/language.service';
import { BattleAnimationsService } from '../shared/BattleAnimations/battle-animations.service';
import { CanLeave, PageLeaveService } from '../shared/can-leave.guard';
import { playAt } from '../shared/game-speed';
import { GameFrameComponent } from '../shared/GameFrame/game-frame';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { EarningsReceiptComponent } from '../shared/Wallet/EarningsReceipt/earnings-receipt';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { PageClock } from '../shared/Standby/page-clock';
import { ToastService } from '../shared/Toast/toast.service';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { AuthStore } from '../store/auth.store';
import { BattleStore } from '../store/battle.store';
import { InventoryStore } from '../store/inventory.store';
import { TournamentStore } from '../store/tournament.store';
import { defeatText, roundKey, TOURNAMENT_BRACKET_PATH } from '../Tournament/rounds';
import { STARTER_PAGE, StarterStore } from '../store/starter.store';
import { BallPickerComponent } from './ball-picker';
import { BattleDirector, COINS } from './battle-director';
import { BattleMenuComponent } from './battle-menu';
import { BattlePanelComponent } from './battle-panel';
import { BattleRaresComponent } from './battle-rares';
import { BattleSayComponent } from './battle-say';
import { BattleSceneComponent } from './battle-scene';
import { BattleThrow } from './battle-throw';
import { likelyAbilities, likelyMoves, speciesOf } from './battle-view';
import { LeagueVictoryComponent } from './league-victory';
import { GymMedalComponent } from './gym-medal';
import { GymResultComponent } from './gym-result';
import { WEEKLY_TEAM_PATH } from '../Leaders/weekly-card';
import { HpBoxComponent } from './hp-box';
import { LeaveDialogComponent } from './leave-dialog';
import {
  difficultyKey,
  keepLeagueGained,
  leagueGained,
  modeOf,
  Ongoing,
  ONGOING_KEY,
  ongoingBattle,
  placeOf,
} from './ongoing-battle';
import { ResultCardComponent } from './result-card';
import { SpeedSelectorComponent } from './speed-selector';
import { TeamExperienceComponent } from './team-experience';
import { StatsCardComponent } from './stats-card';
import { TeamDialogComponent } from './team-dialog';
import { TournamentResultComponent } from './tournament-result';
import { TournamentVictoryComponent } from './tournament-victory';
import {
  faceOf,
  GYM_SCENE,
  LEAGUE_SCENE,
  leaderName,
  leagueTitle,
  rivalOf,
  TOURNAMENT_SCENE,
  trainerText,
} from './trainer-presentation';
import { WildResultComponent } from './wild-result';
import { TierPillComponent } from '../shared/Reputation/Tiers/tier-pill';

/** Where the speed is among the base stats of the catalog */
const SPEED = TRAINING_STATS.indexOf('speed');

/**
 * The battle screen, reached by URL: `/battle?mode=story|arcade|wild|gym|league|tournament`, with
 * `&zone=` or, in a gym, `&leader=`, and with `&difficulty=hard` in a gym or in the league of the hard mode
 */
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
  providers: [
    BattleDirector,
    BattleThrow,
    // The throwing minigame plays with the wild one of the battle
    { provide: WildEncounter, useExisting: BattleThrow },
    { provide: BATTLE_THROW, useExisting: BattleThrow },
  ],
  imports: [
    ScreenComponent,
    EarningsReceiptComponent,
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
    TeamExperienceComponent,
    ResultCardComponent,
    LeagueVictoryComponent,
    LeaveDialogComponent,
    SpeedSelectorComponent,
    BallPickerComponent,
    CircleCatchComponent,
    GymMedalComponent,
    GymResultComponent,
    HpBoxComponent,
    TournamentResultComponent,
    TournamentVictoryComponent,
    WildResultComponent,
    TierPillComponent,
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
  private readonly location = inject(Location);
  private readonly clock = inject(PageClock);

  protected readonly throws = inject(BattleThrow);
  /** With what only the species of a wild battle has */
  private readonly species = signal<PokedexCatalog | null>(null);
  private readonly inventory = inject(InventoryStore);
  private readonly starter = inject(StarterStore);
  private readonly tournaments = inject(TournamentStore);

  private readonly query = inject(ActivatedRoute).snapshot.queryParamMap;
  private readonly mode: BattleMode = modeOf(this.query.get('mode'));
  /** The zone or the leader of the address, which the server may refuse */
  private readonly asked = placeOf(this.mode, this.query);
  /** The species the whistle calls, which only the first battle of the page is against */
  private whistled =
    this.mode === 'wild' ? Number(this.query.get('species')) || undefined : undefined;
  /** Of a gym or of the league: which of the two it is */
  private readonly difficulty: GymDifficulty = this.asked.difficulty ?? 'normal';
  protected readonly leagueQuery = difficultyQuery(this.difficulty);
  /** Where the team against that leader is chosen */
  protected readonly teamLink =
    this.query.get('mode') === 'weekly'
      ? WEEKLY_TEAM_PATH
      : `/leaders/${this.asked.leader ?? ''}/team`;
  /** Where it is fought; until the battle is here, where it was asked for */
  protected readonly zone = signal(this.asked.zone ?? null);
  /** Against a wild Pokémon that can be caught */
  protected readonly wild = this.mode === 'wild';
  /** The weekly challenge, against a gym leader with another team */
  private readonly weekly = this.mode === 'weekly';
  /** Against a gym leader */
  protected readonly gym = this.mode === 'gym' || this.weekly;
  /** One of the five of the Elite Four and the Champion, which waits when it is left */
  protected readonly league = this.mode === 'league';
  /** One of the tournament, with Pokémon that are lent, which waits as well */
  protected readonly tournament = this.mode === 'tournament';
  /** Leaving it is not giving it up */
  protected readonly waits = this.league || this.tournament;
  protected readonly rarityKey = rarityKey;
  protected readonly phone = inject(PHONE_SCREEN)();
  /** Where the way out goes: the bracket, the league, the leaders, the zones of what is fought, or the Arcade */
  protected readonly exitLink = this.tournament
    ? TOURNAMENT_BRACKET_PATH
    : this.league
      ? '/leaders/league'
      : this.gym
        ? '/leaders'
        : this.mode === 'arcade'
          ? '/arcade'
          : this.wild
            ? '/battles/wild'
            : '/battles/trainers';
  /** The same, whole */
  private readonly exitUrl = withDifficulty(this.exitLink, this.difficulty);
  protected readonly scene = computed(() => {
    if (this.gym) {
      return GYM_SCENE;
    }
    if (this.league) {
      return LEAGUE_SCENE;
    }
    if (this.tournament) {
      return TOURNAMENT_SCENE;
    }
    const zone = this.zone();
    return zone && this.store.error() !== 'noZone' ? `pg-${zone}` : this.director.scene();
  });
  /** Why the battle cannot be in the zone, or against the leader, asked for, if that is why there is none */
  protected readonly closed = computed((): TranslationKey | null => {
    const error = this.store.error();
    return error === 'zoneClosed' ||
      error === 'noZone' ||
      error === 'medalClosed' ||
      error === 'hardClosed' ||
      error === 'noLeader' ||
      error === 'noChallenge'
      ? `battleErrors.${error}`
      : null;
  });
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
  /** The screen is gone */
  private left = false;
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
    const goesOn = battle.mode === 'arcade' || !!battle.zone;
    const ending: 'again' | 'next' | 'arcade' =
      goesOn && battle.outcome === 'WON' ? 'next' : battle.mode === 'arcade' ? 'arcade' : 'again';
    return {
      battle,
      ending,
      player,
      rival,
    };
  });

  /** The balls there are to throw; null where none can be */
  protected readonly balls = computed(() => {
    const rival = this.view()?.rival;
    return this.wild && rival
      ? {
          count: this.inventory.loaded() ? this.inventory.ballCount() : null,
          hidden: !!rival.hiding || !!this.view()?.player.aloft,
        }
      : null;
  });
  /** The way out of a wild battle, until it is over: whether it is `open` at all, and `ready` now */
  protected readonly fleeing = computed(() => {
    const battle = this.view()?.battle;
    if (!battle || battle.phase === 'ENDED') {
      return null;
    }
    const open = battle.canFlee;
    return { open, ready: open && battle.phase === 'CHOOSING' && !this.director.busy() };
  });
  /** The wild one just caught, which takes the whole scene */
  protected readonly caught = computed(() => {
    const wild = this.director.result()?.wild;
    return wild?.caught ? wild : null;
  });
  /** The gym medal just won, which takes the whole scene too */
  protected readonly medal = computed(() =>
    this.director.evolution() ? null : (this.director.result()?.gym?.win?.medal ?? null),
  );
  /** The Champion has just been beaten, which takes the whole scene as well */
  protected readonly champion = computed(() =>
    this.director.evolution() ? null : (this.director.result()?.league?.end.hallOfFame ?? null),
  );
  /** The tournament has just been won, which does too */
  protected readonly cup = computed(() => !!this.director.result()?.tournament?.end.champion);
  /** There is nothing to give up any more, and the medal, the Hall of Fame or the trophy are all there is to see */
  protected readonly crowned = computed(
    () => this.medal() !== null || !!this.champion() || this.cup(),
  );
  protected readonly heading = computed((): TranslationKey => {
    if (this.champion()) {
      return 'league.hall';
    }
    if (this.cup()) {
      return 'battles.tournament';
    }
    if (this.medal() !== null) {
      return this.phone ? 'gyms.medalHeading' : 'nav.leaders';
    }
    return this.wild ? 'battle.tallGrass' : 'battle.headingShort';
  });
  /** What is lost by leaving, when it is not what any battle loses */
  protected readonly leaveText = computed(() => {
    const { leader, league } = this.store.battle() ?? {};
    if (league) {
      return this.language.translate('league.leaveBattle');
    }
    if (this.tournament) {
      return this.language.translate('tournament.leaveBattle');
    }
    return leader
      ? this.language.translate('battle.leaveGym', { name: leaderName(leader, this.language) })
      : this.wild
        ? this.language.translate('battle.leaveWild')
        : null;
  });
  /**
   * What the catch paid, line by line. Only on phones, whose battle has no wallet to show it under, and
   * with some bonus to tell; it stays until it is closed
   */
  protected readonly receipt = linkedSignal(() => {
    const earned = this.caught()?.caught?.earned;
    const more =
      earned?.firstCaptureBonus || earned?.berryBonus || earned?.effectBonus || earned?.shinyTokens;
    return this.phone && earned && more ? earned : null;
  });
  protected readonly beatenKey = computed(() => trainerText(this.director.shown(), 'beaten'));
  /** What the streak was giving when the battle began */
  private readonly startBonus = signal(0);
  /** The extra of the streak the result shows, which jumps with it; null out of the zones */
  protected readonly streakBonus = computed(() => {
    const battle = this.store.battle();
    const result = this.director.result();
    if (!battle?.zone || !battle.trainer || !result) {
      return null;
    }
    const jumped = result.outcome !== 'WON' || result.streak === battle.streak;
    return jumped ? (battle.streakBonus ?? 0) : this.startBonus();
  });
  /** What the throw on screen did, told once it has been seen */
  private answer: { turn: TurnResponse; missed: boolean } | null = null;

  /** The zone of a wild battle and its levels */
  private readonly place = computed(() => {
    const battle = this.director.shown();
    if (!this.wild || !battle?.zone || !battle.zoneLevels) {
      return null;
    }
    const levels = this.language.translate('zones.levelsShort', battle.zoneLevels);
    return `${this.language.translate(`zoneNames.${battle.zone}`)} · ${levels}`;
  });

  /** It is of the hard league, as the server says */
  protected readonly hard = computed(() => this.director.shown()?.gymDifficulty === 'hard');

  /** Under the title of a wide screen: who is fought, where and how long the series is */
  protected readonly subtitle = computed(() => this.ofLeague(this.versus()));
  private readonly versus = computed(() => {
    const battle = this.director.shown();
    if (!battle) {
      return null;
    }
    if (this.champion()) {
      return this.language.translate(this.hard() ? 'league.hardMode' : 'league.normalMode');
    }
    if (this.wild) {
      return this.place();
    }
    if (battle.mode === 'arcade') {
      return `${this.language.translate('battle.run')} ×${battle.runWins}`;
    }
    if (!battle.trainer) {
      return null;
    }
    if (battle.tournament && this.cup()) {
      return this.language.translate(roundKey('final', battle.tournament.round));
    }
    const trainer = this.director.trainerLabel();
    const versus = this.language.translate(trainerText(battle, 'versus'), { trainer });
    if (battle.tournament) {
      const round = this.language.translate(roundKey('short', battle.tournament.round));
      return `${versus} · ${this.language.translate('battles.tournament')} · ${round}`;
    }
    if (battle.league) {
      const { champion, number } = battle.league;
      const title = this.language.translate(leagueTitle(champion, faceOf(battle.league).woman));
      return `${versus} · ${title} · ${this.language.translate('league.of', { number })}`;
    }
    return battle.medal === undefined
      ? `${versus} · ${this.whereAndStreak(battle)}`
      : this.language.translate('gyms.of', { trainer: versus, number: battle.medal });
  });

  /** The same on a phone, in fewer words */
  /** The chain of a wild battle, told until the wild one is caught */
  private readonly chain = computed(() => {
    const battle = this.director.shown();
    return this.wild && !this.caught() ? (battle?.chain ?? null) : null;
  });
  protected readonly chainTag = computed(() => {
    const chain = this.chain();
    if (!chain) {
      return null;
    }
    const percent = new Intl.NumberFormat(this.language.language()).format(chain.percent);
    const { full } = chain;
    return this.language.translate(
      this.phone
        ? full
          ? 'battle.chainFullShort'
          : 'battle.chainShort'
        : full
          ? 'battle.chainFull'
          : 'battle.chain',
      {
        name: this.director.names.get(chain.pokemonId) ?? `#${chain.pokemonId}`,
        count: chain.length,
        percent,
      },
    );
  });
  /** The switch of «gentle hit», against a wild one still standing, with the upgrade */
  protected readonly gentle = computed(() => {
    const on = this.store.gentleHit();
    const over = !this.director.shown() || this.director.shown()!.phase === 'ENDED';
    return this.wild && on !== null && !over && !this.caught() ? { on } : null;
  });

  protected async flipGentle(): Promise<void> {
    const saving = this.store.setGentleHit(!this.store.gentleHit());
    // The question says whether the wild one is held at 1 HP
    this.director.askAgain();
    if (!(await saving)) {
      this.director.askAgain();
      this.toasts.error(this.language.translate('battle.gentleFailed'));
    }
  }

  protected readonly phoneSubtitle = computed(
    () => (this.phone && this.chainTag()) || this.ofLeague(this.phoneVersus()),
  );
  private readonly phoneVersus = computed(() => {
    const battle = this.director.shown();
    if (this.champion()) {
      return this.language.translate(this.hard() ? 'league.hardMode' : 'league.normalMode');
    }
    if (!battle?.trainer) {
      return this.place();
    }
    if (battle.league) {
      const name = faceOf(battle.league).name[this.language.language()];
      return `${name} · ${this.language.translate('league.of', { number: battle.league.number })}`;
    }
    if (battle.tournament) {
      const round = this.language.translate(roundKey('short', battle.tournament.round));
      const name = rivalOf(battle.tournament).name[this.language.language()];
      return this.cup() ? round : `${name} · ${round}`;
    }
    if (battle.leader) {
      const name = leaderName(battle.leader, this.language);
      if (this.hard() && this.medal() !== null) {
        // The medal is what there is to see
        return name;
      }
      return this.language.translate('gyms.of', {
        trainer: name,
        number: battle.medal!,
      });
    }
    const language = this.language.language();
    const trainer = this.director
      .trainerLabel()
      .toLocaleLowerCase(language)
      .replace(/(^|\s)\S/g, (letter) => letter.toLocaleUpperCase(language));
    return `${trainer} · ${this.whereAndStreak(battle)}`;
  });

  constructor() {
    let started = false;
    effect(() => {
      if (this.authStore.isLoggedIn() && !started) {
        started = true;
        untracked(() => void this.start());
      }
    });

    if (this.wild) {
      this.inventory.show();
      this.throws.attach({
        name: (member) => this.director.name(member),
        speed: ({ pokemonId }) => this.species()?.baseStats[pokemonId]?.[SPEED] ?? 0,
        throwAt: (ball, quality) => this.throwAt(ball, quality),
        scene: this.scene,
        place: this.place,
        done: () => void this.afterThrow(),
      });
    }

    // While the page waits, the speed is that of what is over it. A ball is always thrown at the same one
    effect(() => {
      if (!this.clock.paused()) {
        playAt(this.throws.ball() ? 1 : this.store.speed());
      }
    });
    const unregister = inject(PageLeaveService).register(this);

    inject(DestroyRef).onDestroy(() => {
      this.left = true;
      // Left before a throw was seen to its end, what it gave is there all the same
      if (this.answer?.turn.battle.phase === 'ENDED') {
        this.store.settle(this.answer.turn);
      }
      this.director.destroy();
      unregister();
      playAt(1);
      // Nothing was started where it cannot be fought, so what was being played is still there
      if (!this.closed() && !['badTeam', 'noRun'].includes(this.store.error() ?? '')) {
        this.forget();
      }
      this.answerLeave(false);
    });
  }

  /** Nothing is said of the normal league, and the Hall of Fame has its own words */
  private ofLeague(text: string | null): string | null {
    return text && this.hard() && !this.champion()
      ? `${text} · ${this.language.translate('gyms.hard')}`
      : text;
  }

  private whereAndStreak({ zone, streak }: Battle): string {
    const where = zone ? `${this.language.translate(`zoneNames.${zone}`)} · ` : '';
    return `${where}${this.language.translate('battle.streak')} ×${streak}`;
  }

  protected teamNames(): string[] {
    return this.director.shown()!.player.members.map((member) => this.director.trueName(member));
  }

  protected async start(): Promise<void> {
    // The whistle starts a battle of its own, whatever was being played
    const ongoing = this.whistled ? null : this.ongoing();
    // A battle left halfway is finished without a starter, but no other one starts
    if (!ongoing && this.starter.pending()) {
      void this.router.navigateByUrl(STARTER_PAGE);
      return;
    }
    this.director.shown.set(null);
    this.gained = ongoing?.gained ?? 0;
    const [battle, names] = await Promise.all([
      ongoing ? this.store.resume(this.mode, this.difficulty) : this.begin(),
      // Without PokeAPI the species are told by their number
      firstValueFrom(this.service.names()).catch(() => new Map<number, string>()),
    ]);
    if (!battle) {
      // What was being played cannot be had back
      if (ongoing) {
        this.forget();
        void this.router.navigateByUrl(this.waits ? this.exitUrl : '/');
      } else if (this.store.error() === 'badTeam') {
        // Who cannot go is told where the team is chosen
        void this.router.navigateByUrl(withDifficulty(this.teamLink, this.difficulty), {
          replaceUrl: true,
        });
      } else if (this.store.error() === 'noRun' || this.store.error() === 'noWhistle') {
        // Its page tells what stops the next battle, or leads to where it can be entered
        void this.router.navigateByUrl(this.exitUrl, { replaceUrl: true });
      }
      return;
    }
    // One of the league or the tournament may have been left halfway, even in another session
    const halfway = this.waits && battle.version > 1;
    if (halfway && this.league) {
      this.gained = leagueGained(battle);
    }
    this.zone.set(battle.zone ?? null);
    this.startBonus.set(battle.streakBonus ?? 0);
    const species = loadCatalog(speciesOf(battle));
    void species
      .then((catalog) =>
        this.animations.prepare(
          likelyMoves(battle, catalog),
          likelyAbilities(battle, catalog),
          battle.player.members.some(({ heldItem }) => heldItem),
        ),
      )
      // Without it they are fetched as they are used
      .catch(() => undefined);
    if (this.wild) {
      // The wild one moves at the pace of its species when a ball is thrown at it
      this.species.set(await species.catch(() => null));
    }
    this.director.names = names;
    this.director.attach(this.root().nativeElement, () => this.changes.detectChanges());
    this.remember();
    // It may have come back to a page that waits under something else, as after a reload
    if (this.clock.paused()) {
      await new Promise<void>((resolve) => this.clock.after(0, resolve));
    }
    if (ongoing || halfway) {
      await this.director.resume(battle, this.gained);
    } else {
      await this.director.intro(battle);
    }
  }

  /** Against a leader, with the last team chosen: trying again needs no other choice */
  private begin(): Promise<Battle | null> {
    if (this.league) {
      return this.store.startLeague(this.difficulty);
    }
    if (this.tournament) {
      return this.store.startTournament();
    }
    if (this.weekly) {
      return this.store.startWeekly();
    }
    if (this.gym) {
      return this.store.startGym(this.asked.leader ?? '', this.difficulty);
    }
    const species = this.whistled;
    if (!species) {
      return this.store.start(this.mode, this.zone());
    }
    this.whistled = undefined;
    // Out of the address, so loading the page again goes on with the battle and blows no whistle
    this.location.replaceState(
      this.router
        .createUrlTree(['/battle'], { queryParams: { mode: this.mode, zone: this.zone() } })
        .toString(),
    );
    return this.store.start(this.mode, this.zone(), species);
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

  /** Out of a battle of the league or the tournament, which the server keeps as it is */
  protected pause(): void {
    this.abandoned = true;
    this.forget();
    this.director.destroy();
    this.answerLeave(true);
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
    const loss = this.tournament ? this.tournaments.loss() : null;
    if (loss) {
      this.toasts.success(defeatText(loss, this.language));
    }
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
    return ongoingBattle(this.mode, this.asked);
  }

  private remember(): void {
    const ongoing: Ongoing = {
      mode: this.mode,
      ...this.asked,
      gained: this.gained,
    };
    this.document.defaultView?.sessionStorage?.setItem(
      difficultyKey(ONGOING_KEY, this.difficulty),
      JSON.stringify(ongoing),
    );
    const battle = this.store.battle();
    if (this.league && battle) {
      keepLeagueGained(battle, this.gained);
    }
  }

  private forget(): void {
    this.document.defaultView?.sessionStorage?.removeItem(
      difficultyKey(ONGOING_KEY, this.difficulty),
    );
  }

  /** «Abandon» and the way back: a battle that is not over asks before it goes */
  protected exit(): void {
    void this.router.navigateByUrl(this.exitUrl);
  }

  /** A lost or fled Arcade series is over: back to the minigames, where its ranking is */
  protected leave(): void {
    void this.router.navigateByUrl('/arcade');
  }

  protected flee(): void {
    if (this.fleeing()?.ready) {
      void this.act({ type: 'flee' });
    }
  }

  protected async act(action: BattleAction): Promise<void> {
    if (this.director.busy()) {
      return;
    }
    // Locked until what the answer tells has been played
    this.director.busy.set(true);
    this.director.party.set(false);
    this.director.menu.set('none');
    await this.goOn(await this.store.turn(action));
  }

  /**
   * Tells the server how a ball was thrown. Nothing of it is on the battlefield until the throw has
   * been seen, and `null` when it could not be thrown, so nothing was spent
   */
  private async throwAt(
    ball: BallDefinition,
    quality: ThrowName,
  ): Promise<{ caught: boolean; shakes: number } | null> {
    this.director.busy.set(true);
    const turn = await this.store.turn({ type: 'ball', ball: ball.name, throw: quality });
    const thrown = turn?.events.find((event) => event.type === 'ball');
    if (this.abandoned) {
      return null;
    }
    if (!turn || !thrown) {
      const failed = this.store.error() === 'failed';
      if (!failed) {
        this.throws.stop();
      }
      await this.goOn(null, failed);
      return null;
    }
    // From here on a reload finds the battle after the throw
    this.keep(turn);
    this.answer = { turn, missed: quality === 'missed' };
    return thrown;
  }

  private async afterThrow(): Promise<void> {
    const answer = this.answer;
    this.answer = null;
    this.throws.stop();
    if (answer && !this.abandoned) {
      this.changes.detectChanges();
      await this.tell(answer.turn, answer.missed);
    }
  }

  /** What the experience won so far is, and whether there is still a battle to come back to */
  private keep(answer: TurnResponse): void {
    this.gained += answer.events.reduce(
      (total, event) => total + (event.type === 'experience' ? event.amount : 0),
      0,
    );
    if (answer.battle.phase === 'ENDED') {
      this.forget();
      if (this.tournament) {
        // A reload in the result, or going back to it, finds the bracket rather than the next battle
        this.location.replaceState(TOURNAMENT_BRACKET_PATH);
      }
    } else {
      this.remember();
    }
  }

  /** Plays what a turn did, whose experience is already kept */
  private async tell(answer: TurnResponse, missed = false): Promise<void> {
    await this.director.playTurn(answer, missed);
    if (answer.rare && (answer.rare.won || answer.rare.choice)) {
      this.wonRare.set(answer.rare.won);
      this.raresShown.set(true);
    }
    if (answer.league && !answer.league.won) {
      void this.tellBerries(answer.berries ?? [], answer.battle.player.members);
      if (!this.left) {
        // Who has won and the way to another draw are there
        this.exit();
      }
    }
    if (answer.battle.outcome === 'FLED') {
      void this.tellBerries(answer.berries ?? [], answer.battle.player.members);
      if (this.wild && !this.left) {
        this.exit();
      }
    }
  }

  /** The battle after what the server answered; [throwing] when it goes on with the ball in the hand */
  private async goOn(answer: TurnResponse | null, throwing = false): Promise<void> {
    // Given up while the answer was on its way
    if (this.abandoned) {
      if (answer?.battle.phase === 'ENDED') {
        this.store.settle(answer);
      }
      return;
    }
    if (answer) {
      this.keep(answer);
      await this.tell(answer);
    } else if (this.store.error() === 'gone') {
      // Nothing to come back to: what is asked next is a new battle
      this.forget();
    } else if (this.store.error()) {
      // The same battle stays, to try again: starting another one would lose the streak
      const noBall = this.store.error() === 'noBall';
      this.store.clearError();
      this.toasts.error(this.language.translate(noBall ? 'battle.noBalls' : 'battleErrors.failed'));
      if (throwing) {
        this.director.busy.set(false);
      } else {
        await this.director.ready();
      }
    }
  }
}
