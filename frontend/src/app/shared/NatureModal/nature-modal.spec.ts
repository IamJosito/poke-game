import { TestBed } from '@angular/core/testing';
import { loadWholeCatalog } from '../../testing/catalog';
import { snapshotHtml } from '../../testing/html';
import { NatureModalComponent } from './nature-modal';

describe('NatureModalComponent', () => {
  async function setup() {
    const catalog = await loadWholeCatalog();
    const fixture = TestBed.createComponent(NatureModalComponent);
    fixture.componentRef.setInput('catalog', catalog);
    fixture.componentRef.setInput('selected', 'modest');
    const picked = vi.fn();
    const closed = vi.fn();
    fixture.componentInstance.picked.subscribe(picked);
    fixture.componentInstance.closed.subscribe(closed);
    TestBed.tick();
    return { element: fixture.nativeElement as HTMLElement, picked, closed };
  }

  it('shows the 25 natures in 5 rows of 5, the neutral ones on the diagonal', async () => {
    const { element } = await setup();
    const cells = [...element.querySelectorAll('[data-nature]')];

    expect(cells).toHaveLength(25);
    expect(new Set(cells.map((cell) => cell.getAttribute('data-nature'))).size).toBe(25);
    expect(
      cells.filter((_, index) => index % 6 === 0).map((cell) => cell.textContent?.trim()),
    ).toEqual(['Hardy', 'Docile', 'Serious', 'Bashful', 'Quirky']);
    expect(element.querySelector('[data-nature="modest"]')!.getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('says which nature was picked, or that it closed', async () => {
    const { element, picked, closed } = await setup();

    element.querySelector<HTMLElement>('[data-nature="bold"]')!.click();
    element.querySelector<HTMLElement>('[data-close-x]')!.click();

    expect(picked).toHaveBeenCalledWith('bold');
    expect(closed).toHaveBeenCalledTimes(1);
  });
});
