import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../testing/html';
import { PreviewSlotComponent } from './preview-slot';

describe('PreviewSlotComponent', () => {
  it('keeps its room empty until something is chosen, and then shows its picture', async () => {
    const fixture = TestBed.createComponent(PreviewSlotComponent);
    const element = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
    expect(element.querySelector('[data-preview-slot]')).not.toBeNull();
    expect(element.querySelector('img')).toBeNull();

    fixture.componentRef.setInput('src', '/assets/items/master-ball.png');
    fixture.componentRef.setInput('alt', 'Master Ball');
    await fixture.whenStable();

    expect(element.querySelector('img')?.getAttribute('alt')).toBe('Master Ball');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });
});
