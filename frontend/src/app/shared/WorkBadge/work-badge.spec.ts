import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../testing/html';
import { WorkBadgeComponent } from './work-badge';

describe('WorkBadgeComponent', () => {
  it('says the Pokémon is working', async () => {
    const fixture = TestBed.createComponent(WorkBadgeComponent);
    await fixture.whenStable();

    expect(snapshotHtml(fixture.nativeElement)).toMatchSnapshot();
  });

  it('says it is at the daycare', async () => {
    const fixture = TestBed.createComponent(WorkBadgeComponent);
    fixture.componentRef.setInput('daycare', true);
    await fixture.whenStable();

    const badge = (fixture.nativeElement as HTMLElement).querySelector('[role="img"]')!;
    expect(badge.getAttribute('aria-label')).toBe('At the Daycare');
  });
});
