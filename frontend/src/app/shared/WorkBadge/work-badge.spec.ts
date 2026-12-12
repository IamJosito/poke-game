import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../testing/html';
import { WorkBadgeComponent } from './work-badge';

describe('WorkBadgeComponent', () => {
  it('says the Pokémon is working', async () => {
    const fixture = TestBed.createComponent(WorkBadgeComponent);
    await fixture.whenStable();

    expect(snapshotHtml(fixture.nativeElement)).toMatchSnapshot();
  });
});
