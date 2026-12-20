import { TestBed } from '@angular/core/testing';
import { lastReward, levelReward } from '../../../testing/reputation';
import { formatAmount } from '../format-amount';
import { injectRewardView } from './reward-view';

describe('reward view', () => {
  const view = () => TestBed.runInInjectionContext(injectRewardView);

  it('names every part, and counts them when they would not fit', () => {
    const reward = view()(
      levelReward(10, {
        items: [{ id: 'iron', quantity: 2 }],
        money: 2000,
        shinyTokens: 1,
      }),
    );

    expect(reward.lines).toEqual(['3 prizes']);
    expect(reward.parts).toMatchSnapshot();
  });

  it('gives the sprites of the legendaries', () => {
    expect(view()(lastReward()).legends).toMatchSnapshot();
  });

  it('separates thousands also with four digits', () => {
    expect(formatAmount(2150, 'es')).toBe('2.150');
  });
});
