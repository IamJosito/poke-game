import { TestBed } from '@angular/core/testing';
import { LevelReward } from '../../../models/reputation.model';
import { snapshotHtml } from '../../../testing/html';
import { lastReward, levelReward } from '../../../testing/reputation';
import { RewardCardComponent } from './reward-card';
import { injectRewardView } from './reward-view';

describe('RewardCardComponent', () => {
  async function setup(reward: LevelReward, pending: number) {
    const fixture = TestBed.createComponent(RewardCardComponent);
    const view = TestBed.runInInjectionContext(injectRewardView);
    fixture.componentRef.setInput('reward', view(reward));
    fixture.componentRef.setInput('pending', pending);
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    await fixture.whenStable();
    return { element: fixture.nativeElement as HTMLElement, closed };
  }

  it('says the legendaries go to the Box, and closes with Escape', async () => {
    const { element, closed } = await setup(lastReward(), 0);
    element.querySelector('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }));

    expect(closed).toHaveBeenCalled();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('says the Bag and the wallet, and how many are left', async () => {
    const { element } = await setup(levelReward(8, { money: 500 }), 2);

    expect(element.querySelector('[data-saved]')!.textContent!.replace(/\s+/g, ' ').trim()).toBe(
      'Saved in your Bag and your wallet. You have 2 rewards left to claim.',
    );
    expect(snapshotHtml(element)).toMatchSnapshot();
  });
});
