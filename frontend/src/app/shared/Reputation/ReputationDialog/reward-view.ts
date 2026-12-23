import { inject } from '@angular/core';
import { LevelReward, RewardState } from '../../../models/reputation.model';
import { LanguageService } from '../../../services/language.service';
import { shinySpriteUrl, spriteUrl } from '../../../transformer/pokemon.transformer';
import { resourceView } from '../../resources/resource-view';
import { formatAmount } from '../format-amount';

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
  /** As `state`, but to claim also while its rare item is to be chosen */
  status: RewardState;
  /** The rare item is what is left to claim, as the rest is claimed */
  onlyRare: boolean;
  /** What is said of its rare item until it is chosen */
  rare: string | null;
};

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
    const { choice } = reward;
    const choosing = choice?.state === 'claimable';
    const money = choosing && choice.money;
    return {
      ...reward,
      status: choosing ? 'claimable' : reward.state,
      onlyRare: choosing && reward.state === 'claimed',
      rare:
        !choice || choice.state === 'claimed'
          ? null
          : money
            ? `₽${formatAmount(money, language.language())}`
            : language.translate('reputation.rareTag'),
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
