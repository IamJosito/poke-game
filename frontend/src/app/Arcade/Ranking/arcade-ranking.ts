import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import type { Minigame } from '../../Minigames/wild-encounter';
import { CALM_MOTION } from '../../shared/reduced-motion';
import { SoundService } from '../../sound/sound.service';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { ArcadeStore } from '../../store/arcade.store';
import { AuthStore } from '../../store/auth.store';
import { DEFAULT_SPRITE_ID, trainerSpriteUrl } from '../../transformer/trainer.transformer';
import { findSprite } from '../../Trainer/catalog/catalog';
import { ARCADE_GAMES, arcadeGameName } from '../arcade-games';

/** How long the table takes to fade out before the one of another minigame */
export const FADE_OUT_MS = 120;

/**
 * The ranking of the arcade, in its panel of the list of minigames.
 * Only an account can read it, so a visitor is asked to log in.
 */
@Component({
  selector: 'app-arcade-ranking',
  templateUrl: './arcade-ranking.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  host: { class: 'flex min-h-0 flex-1 flex-col gap-3' },
})
export class ArcadeRankingComponent {
  protected readonly arcadeStore = inject(ArcadeStore);
  protected readonly authStore = inject(AuthStore);

  /** Id of the title, which names whatever holds the ranking */
  readonly headingId = input.required<string>();
  /** The visitor asked to log in, so whatever holds the ranking can get out of the way */
  readonly loginRequested = output<void>();

  protected readonly games = ARCADE_GAMES;
  protected readonly gameName = arcadeGameName;
  protected readonly fading = signal(false);
  private readonly sound = inject(SoundService);
  private readonly calmMotion = inject(CALM_MOTION);
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  /** Changes the ranking shown, fading unless motion is reduced */
  protected pick(game: Minigame): void {
    clearTimeout(this.timer);
    this.fading.set(false);
    if (game === this.arcadeStore.rankingGame()) {
      return;
    }
    this.sound.play('select');
    if (this.calmMotion()) {
      void this.arcadeStore.showRanking(game);
      return;
    }
    this.fading.set(true);
    this.timer = setTimeout(() => {
      void this.arcadeStore.showRanking(game);
      this.fading.set(false);
    }, FADE_OUT_MS);
  }

  protected logIn(): void {
    this.loginRequested.emit();
    this.authStore.openLogin();
  }

  /** The picture of a trainer, the default one when they never chose or the sprite is unknown */
  protected spriteUrl(id: string | null): string {
    return trainerSpriteUrl(findSprite(id ?? DEFAULT_SPRITE_ID).id);
  }

  /** Gold for the first place, the plain tag for the second and the dark one for the rest */
  protected medal(rank: number): string {
    return rank === 1 ? 'pg-gold' : rank === 2 ? '' : 'pg-dk';
  }
}
