import { faTrophy } from '@fortawesome/free-solid-svg-icons/faTrophy';
import { IconComponent } from '../../shared/Icon/icon';
import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { ArcadeStore } from '../../store/arcade.store';
import { AuthStore } from '../../store/auth.store';
import { DEFAULT_SPRITE_ID, trainerSpriteUrl } from '../../transformer/trainer.transformer';
import { findSprite } from '../../Trainer/catalog/catalog';

/**
 * The ranking of the arcade: beside the minigames on wide screens and in a sheet on the rest.
 * Only an account can read it, so a visitor is asked to log in.
 */
@Component({
  selector: 'app-arcade-ranking',
  templateUrl: './arcade-ranking.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, TranslatePipe],
  host: { class: 'flex min-h-0 flex-1 flex-col gap-2' },
})
export class ArcadeRankingComponent {
  protected readonly icons = { ranking: faTrophy };
  protected readonly arcadeStore = inject(ArcadeStore);
  protected readonly authStore = inject(AuthStore);

  /** Id of the title, which names whatever holds the ranking */
  readonly headingId = input.required<string>();
  /** The visitor asked to log in, so whatever holds the ranking can get out of the way */
  readonly loginRequested = output<void>();

  protected logIn(): void {
    this.loginRequested.emit();
    this.authStore.openLogin();
  }

  /** The picture of a trainer, the default one when they never chose or the sprite is unknown */
  protected spriteUrl(id: string | null): string {
    return trainerSpriteUrl(findSprite(id ?? DEFAULT_SPRITE_ID).id);
  }

  /** Gold, silver and bronze for the first three places */
  protected medal(rank: number): string {
    return (
      [
        'border-[#b8860b] bg-[#ffd84a] text-[#7a5800]',
        'border-gray-400 bg-gray-200 text-gray-700',
        'border-[#c8743c] bg-[#f0b27a] text-[#6b3a14]',
      ][rank - 1] ?? 'border-transparent'
    );
  }
}
