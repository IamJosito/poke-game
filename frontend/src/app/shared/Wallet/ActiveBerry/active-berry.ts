import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslationKey } from '../../../i18n/translations';
import { LanguageService } from '../../../services/language.service';
import { InventoryStore } from '../../../store/inventory.store';
import { TranslatePipe } from '../../TranslatePipe/translate.pipe';
import { Berry, BERRY_WILD, berrySpriteUrl, MONEY_BONUS_PERCENT } from '../berries';
import { SHINY_CHANCE } from '../../../Minigames/CircleCatch/capture-rules';

/** `2:05` for 125 seconds */
export function clockTime(seconds: number): string {
  const whole = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** The name of a berry in the language of the app */
export function berryNameKey(id: string): TranslationKey {
  return `berryNames.${id}` as TranslationKey;
}

/** What a berry does, in the language of the app */
export function berryEffectText(berry: Berry, language: LanguageService): string {
  switch (berry.effect) {
    case 'more-money':
      return language.translate('berry.more-money', { percent: MONEY_BONUS_PERCENT });
    case 'more-shinies':
      return language.translate('berry.more-shinies', {
        odds: Math.round(1 / BERRY_WILD.shinyChance),
        usual: Math.round(1 / SHINY_CHANCE),
      });
    case 'more-of-a-type':
      return language.translate('berry.more-of-a-type', {
        type: language.translate(`types.${berry.type ?? 'normal'}`),
      });
    default:
      return language.translate(`berry.${berry.effect}`);
  }
}

/**
 * The berry working and the time it has left, counting down each second. `compact` is the small
 * chip of the title bar, which shows nothing while no berry works. With «lasting berries» it is all
 * of them: a chip each, or else a box each, three in a row.
 */
@Component({
  selector: 'app-active-berry',
  templateUrl: './active-berry.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, NgOptimizedImage],
})
export class ActiveBerryComponent {
  private readonly inventory = inject(InventoryStore);
  private readonly language = inject(LanguageService);
  readonly compact = input(false);

  protected readonly lasting = computed(() => this.inventory.lastingBerries());
  protected readonly working = computed(() =>
    this.inventory.activeBerries().map(({ berry, secondsLeft }) => ({
      berry,
      name: this.language.translate(berryNameKey(berry.id)),
      effect: berryEffectText(berry, this.language),
      image: berrySpriteUrl(berry.id),
      time: clockTime(secondsLeft),
    })),
  );
  protected readonly active = computed(() => this.working()[0] ?? null);
}
