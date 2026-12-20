import { TestBed } from '@angular/core/testing';
import { LevelReward } from '../../../models/reputation.model';
import { snapshotHtml } from '../../../testing/html';
import { lastReward, levelReward } from '../../../testing/reputation';
import { RewardCellsComponent } from './reward-cells';
import { injectRewardView } from './reward-view';

describe('RewardCellsComponent', () => {
  async function setup(rewards: LevelReward[], boxesFull = false) {
    const fixture = TestBed.createComponent(RewardCellsComponent);
    const view = TestBed.runInInjectionContext(injectRewardView);
    fixture.componentRef.setInput('rewards', rewards.map(view));
    fixture.componentRef.setInput('boxesFull', boxesFull);
    fixture.componentRef.setInput('focus', 100);
    fixture.componentRef.setInput('level', 100);
    const claim = vi.fn();
    fixture.componentInstance.claim.subscribe(claim);
    await fixture.whenStable();
    return { element: fixture.nativeElement as HTMLElement, claim };
  }

  it.each(['claimable', 'claimed'] as const)('shows the last level %s', async (state) => {
    const { element, claim } = await setup([levelReward(99), lastReward({ state })]);
    element.querySelector<HTMLElement>('[data-claim]')?.click();

    expect(claim.mock.calls).toEqual(state === 'claimable' ? [[100]] : []);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('blocks the last level with the Boxes full', async () => {
    const { element, claim } = await setup([lastReward({ state: 'claimable' })], true);
    element.querySelector<HTMLElement>('[data-claim]')!.click();

    expect(claim).toHaveBeenCalledWith(100);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });
});
