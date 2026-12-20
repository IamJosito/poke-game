import { inject } from '@angular/core';
import { LevelReward } from '../../../models/reputation.model';
import { LanguageService } from '../../../services/language.service';
import { shinySpriteUrl, spriteUrl } from '../../../transformer/pokemon.transformer';
import { resourceView } from '../../resources/resource-view';

/** One thing of a reward: its name, its picture or symbol, and how many */
export type RewardPart = {
  key: string;
  label: string;
  sprite: string | null;
  symbol: string | null;
  quantity: number;
};

/** A reward as the lists draw it */
export type RewardView = LevelReward & {
  parts: RewardPart[];
  /** The text under the picture; several things are counted when their names would not fit */
  lines: string[];
  /** Every name, for who cannot see the pictures */
  name: string;
  legends: string[];
};

/** With the thousands separator also for four digits, which Spanish leaves out by default */
export function formatAmount(value: number, language: string): string {
  return new Intl.NumberFormat(language, {
    useGrouping: 'always',
  } as unknown as Intl.NumberFormatOptions).format(value);
}

/** Turns rewards into what is drawn, in the current language */
export function injectRewardView(): (reward: LevelReward) => RewardView {
  const language = inject(LanguageService);
  return (reward) => {
    const parts: RewardPart[] = reward.items.map(({ id, quantity }) => {
      const { key, name, sprite } = resourceView({ itemId: id }, language, [])!;
      return { key, label: `${name} ×${quantity}`, sprite, symbol: null, quantity };
    });
    if (reward.money) {
      const label = `₽${formatAmount(reward.money, language.language())}`;
      parts.push({ key: 'money', label, sprite: null, symbol: '₽', quantity: reward.money });
    }
    if (reward.shinyTokens) {
      const label = `✦ ${reward.shinyTokens}`;
      parts.push({ key: 'tokens', label, sprite: null, symbol: '✦', quantity: reward.shinyTokens });
    }
    const legends = reward.pokemon.map(({ id, shiny }) =>
      shiny ? shinySpriteUrl(id) : spriteUrl(id),
    );
    const labels = parts.map(({ label }) => label);
    return {
      ...reward,
      parts,
      lines:
        parts.length > 2
          ? [language.translate('reputation.bundle', { count: parts.length })]
          : labels,
      name: legends.length ? language.translate('reputation.legendariesList') : labels.join(', '),
      legends,
    };
  };
}
