import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../testing/html';
import { HourglassIconComponent } from './hourglass-icon';

describe('HourglassIconComponent', () => {
  it('draws the hourglass, hidden from screen readers', async () => {
    const fixture = TestBed.createComponent(HourglassIconComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.getAttribute('aria-hidden')).toBe('true');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });
});
