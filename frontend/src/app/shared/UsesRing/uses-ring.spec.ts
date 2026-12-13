import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../testing/html';
import { UsesRingComponent } from './uses-ring';

describe('UsesRingComponent', () => {
  async function setup(left: number, total: number, limited = false) {
    const fixture = TestBed.createComponent(UsesRingComponent);
    fixture.componentRef.setInput('icon', '/api/set-icons/1');
    fixture.componentRef.setInput('left', left);
    fixture.componentRef.setInput('total', total);
    fixture.componentRef.setInput('limited', limited);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    return {
      element,
      segments: () => element.querySelectorAll('circle').length,
      lit: () => element.querySelectorAll('circle[data-lit="true"]').length,
      label: () => element.querySelector('[role="img"]')!.getAttribute('aria-label'),
    };
  }

  it('has a segment per use, the spent ones greyed, and only reads the number out', async () => {
    const { element, segments, lit, label } = await setup(2, 3, true);

    expect([segments(), lit()]).toEqual([3, 2]);
    expect(label()).toBe('You have 2 uses left');
    expect(element.querySelector('[data-limited]')).not.toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it.each([
    [25, 25, 10, 10],
    [1, 25, 10, 1],
    [13, 25, 10, 6],
    [0, 25, 10, 0],
    [1, 1, 1, 1],
  ])('shares %i of %i uses among %i segments, %i of them left', async (left, total, count, on) => {
    const { segments, lit } = await setup(left, total);

    expect([segments(), lit()]).toEqual([count, on]);
  });
});
