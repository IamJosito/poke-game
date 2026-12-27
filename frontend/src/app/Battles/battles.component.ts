import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { BattleRaresComponent } from '../Battle/battle-rares';
import { TranslationKey } from '../i18n/translations';
import { ballCount, BallInventoryService } from '../Minigames/CircleCatch/ball-inventory.service';
import { ballSpriteUrl } from '../Minigames/CircleCatch/balls/ball-catalog';
import { LanguageService } from '../services/language.service';
import { MEDAL_COUNT, MEDALS_WON } from '../services/medals';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { ActiveBerryComponent } from '../shared/Wallet/ActiveBerry/active-berry';
import { AuthStore } from '../store/auth.store';
import { BattleStore } from '../store/battle.store';
import { GymStore } from '../store/gym.store';
import { BattleZoneStore } from '../store/battle-zone.store';
import { rivalSpriteUrl } from '../Trainer/catalog/rivals';
import { spriteUrl } from '../transformer/pokemon.transformer';

/** One of the ways to fight, as its card shows it */
type Option = {
  id: 'wild' | 'trainers' | 'tournament';
  heading: TranslationKey;
  text: TranslationKey;
  /** Its picture, behind a drawing or, when it is locked, a lock */
  scene: string;
  art: string;
  tag: { text: string; look: string } | null;
  action: TranslationKey;
  /** Where its button leads, or null when it is locked */
  link: string | null;
};

/** The Pokémon in the tall grass of the card */
const WILD_POKEMON = 418;

/** The tournament cannot be played yet. With its path here, the eight medals open it */
const TOURNAMENT_PATH = null as string | null;

/**
 * The Pokémon battles, at /battles: the tall grass, the trainers and the tournament. Without an
 * account only the tall grass is open, to catch with the minigames.
 */
@Component({
  selector: 'app-battles',
  templateUrl: './battles.component.html',
  styleUrl: './battles.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ActiveBerryComponent,
    BattleRaresComponent,
    PgIconComponent,
    RouterLink,
    ScreenComponent,
    TranslatePipe,
  ],
  // Each visit asks for the zones again
  providers: [BattleZoneStore],
})
export class BattlesComponent {
  protected readonly authStore = inject(AuthStore);
  protected readonly battles = inject(BattleStore);
  private readonly zones = inject(BattleZoneStore);
  private readonly inventory = inject(BallInventoryService);
  private readonly language = inject(LanguageService);
  private readonly medals = inject(MEDALS_WON);
  private readonly gyms = inject(GymStore);

  /** The rare item pending to choose is on screen */
  protected readonly choosing = signal(false);

  protected readonly options = computed((): Option[] => {
    const account = this.authStore.isLoggedIn();
    const count = this.zones.count();
    const streak = this.zones.list()?.streak;
    const champion = this.medals() >= MEDAL_COUNT;
    const tournament = account && champion ? TOURNAMENT_PATH : null;
    return [
      {
        id: 'wild',
        heading: 'zones.wild',
        text: account ? 'battles.wildText' : 'battles.wildGuest',
        scene: 'pg-pradera',
        art: spriteUrl(WILD_POKEMON),
        tag:
          account && count
            ? { text: this.language.translate('battles.zones', count), look: 'pg-dk' }
            : null,
        action: account ? 'battles.chooseZone' : 'battles.catch',
        link: account ? '/battles/wild' : '/minigames',
      },
      {
        id: 'trainers',
        heading: 'zones.trainers',
        text: 'battles.trainersText',
        scene: 'pg-costa',
        art: rivalSpriteUrl('blackbelt'),
        tag:
          account && streak
            ? {
                text: this.language.translate('battles.streak', { count: streak }),
                look: 'pg-gold',
              }
            : null,
        action: account ? 'battles.chooseZone' : 'battles.needsLogin',
        link: account ? '/battles/trainers' : null,
      },
      {
        id: 'tournament',
        heading: 'battles.tournament',
        text:
          !account || tournament
            ? 'battles.tournamentText'
            : champion
              ? 'battles.tournamentSoon'
              : 'battles.tournamentLocked',
        scene: 'pg-torneo',
        art: '/assets/ui/sprites/trofeo.png',
        tag: !account
          ? null
          : tournament
            ? { text: this.language.translate('battles.open'), look: 'pg-gr' }
            : {
                text: this.language.translate('battles.medals', {
                  count: this.medals(),
                  all: MEDAL_COUNT,
                }),
                look: 'pg-dk',
              },
        action: !account
          ? 'battles.needsLogin'
          : tournament
            ? 'battles.seeTournament'
            : champion
              ? 'nav.soon'
              : 'battles.locked',
        link: tournament,
      },
    ];
  });

  /** The balls in the bag, with how many of each */
  protected readonly carried = computed(() => {
    const counts = this.inventory.counts();
    return this.inventory.owned().map((ball) => ({
      id: ball.name,
      label: ball.label[this.language.language()],
      sprite: ballSpriteUrl(ball),
      count: ballCount(counts.get(ball.name) ?? 0),
    }));
  });

  constructor() {
    effect(() => {
      if (this.authStore.isLoggedIn()) {
        // Only read: the zones stay new until they are seen in their own screen
        untracked(() => {
          void this.zones.read();
          void this.gyms.load();
        });
      }
      untracked(() => void this.battles.loadRare());
    });
  }
}
