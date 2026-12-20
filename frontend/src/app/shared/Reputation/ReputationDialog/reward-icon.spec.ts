import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../../testing/html';
import { RewardIconComponent } from './reward-icon';

describe('RewardIconComponent', () => {
  it.each(['check', 'lock'] as const)('draws the %s', async (icon) => {
    const fixture = TestBed.createComponent(RewardIconComponent);
    fixture.componentRef.setInput('icon', icon);
    await fixture.whenStable();

    expect(snapshotHtml(fixture.nativeElement as HTMLElement)).toMatchSnapshot();
  });
});
