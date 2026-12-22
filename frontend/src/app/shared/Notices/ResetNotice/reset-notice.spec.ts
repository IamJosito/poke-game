import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../../testing/html';
import { ResetNoticeComponent } from './reset-notice';

describe('ResetNoticeComponent', () => {
  async function setup() {
    const fixture = TestBed.createComponent(ResetNoticeComponent);
    await fixture.whenStable();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    return { element: fixture.nativeElement as HTMLElement, closed };
  }

  it('tells, in red, everything the reset took away', async () => {
    const { element } = await setup();
    const dialog = element.querySelector('dialog')!;
    expect(dialog.getAttribute('role')).toBe('alertdialog');
    expect(dialog.querySelector('h2')!.textContent).toContain('Your progress was reset');
    expect([...dialog.querySelectorAll('li')].map((item) => item.textContent!.trim())).toEqual([
      'Your Pokémon',
      'Your items',
      'Your money',
      'The cosmetics you bought',
    ]);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('closes with its button or with Escape', async () => {
    const { element, closed } = await setup();
    expect(element.querySelector('[data-close]')!.textContent!.trim()).toBe('Got it');
    element.querySelector<HTMLButtonElement>('[data-close]')!.click();
    const escape = new Event('cancel', { cancelable: true });
    element.querySelector('dialog')!.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    expect(closed).toHaveBeenCalledTimes(2);
  });
});
