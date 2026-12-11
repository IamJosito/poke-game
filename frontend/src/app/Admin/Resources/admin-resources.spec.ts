import { TestBed } from '@angular/core/testing';
import { AdminHistoryComponent } from '../History/admin-history';
import { snapshotHtml } from '../../testing/html';
import { AdminResourcesComponent } from './admin-resources';

describe('Admin sections still to come', () => {
  it.each([
    ['resources', AdminResourcesComponent, 'Manage resources'],
    ['history', AdminHistoryComponent, 'Change history'],
  ])('shows the %s section as coming soon', async (_, component, heading) => {
    const fixture = TestBed.createComponent(component as new () => unknown);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('h2')?.textContent?.trim()).toBe(heading);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });
});
