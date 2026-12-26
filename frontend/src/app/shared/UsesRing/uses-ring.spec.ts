import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../testing/html';
import { UsesRingComponent } from './uses-ring';

describe('UsesRingComponent', () => {
  async function setup(left: number, total: number) {
    const fixture = TestBed.createComponent(UsesRingComponent);
    fixture.componentRef.setInput('icon', '/api/set-icons/1');
    fixture.componentRef.setInput('left', left);
    fixture.componentRef.setInput('total', total);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const ring = element.querySelector('[role="img"]')!;
    return { element, ring };
  }

  it('only reads the number of uses out', async () => {
    const { element, ring } = await setup(2, 3);

    expect(ring.getAttribute('aria-label')).toBe('You have 2 uses left');
    expect(ring.textContent?.trim()).toBe('');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it.each([
    [25, 25, '100'],
    [13, 25, '52'],
    [1, 25, '4'],
    [0, 25, '0'],
    [1, 1, '100'],
  ])('fills the ring with the share of %i of %i uses', async (left, total, share) => {
    const { ring } = await setup(left, total);

    expect(ring.getAttribute('data-share')).toBe(share);
  });
});
