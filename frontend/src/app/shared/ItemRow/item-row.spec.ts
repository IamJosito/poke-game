import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../testing/html';
import { ItemRowComponent } from './item-row';

describe('ItemRowComponent', () => {
  async function setup(inputs: Record<string, unknown>) {
    const fixture = TestBed.createComponent(ItemRowComponent);
    for (const [name, value] of Object.entries({ name: 'Poké Ball', ...inputs })) {
      fixture.componentRef.setInput(name, value);
    }
    const picked = vi.fn();
    fixture.componentInstance.picked.subscribe(picked);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    return { element, picked, button: element.querySelector('button')! };
  }

  it('shows the name and how many there are, and says when it is chosen', async () => {
    const { element, picked, button } = await setup({ quantity: 7, selected: true });

    button.click();

    expect(picked).toHaveBeenCalledTimes(1);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(element.querySelector('[data-item-quantity]')?.textContent).toBe('×7');
    expect(element.querySelector('[data-in-use]')).toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('can be shown as a card', async () => {
    const { element, button } = await setup({ quantity: 3, layout: 'card' });

    expect(button.classList).toContain('flex-col');
    expect(element.querySelector('[data-item-quantity]')?.textContent).toBe('×3');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('marks what is in use, without a quantity', async () => {
    const { element } = await setup({ inUse: true });

    expect(element.querySelector('[data-item-quantity]')).toBeNull();
    expect(element.querySelector('[data-in-use]')?.textContent).toBe('In use');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });
});
