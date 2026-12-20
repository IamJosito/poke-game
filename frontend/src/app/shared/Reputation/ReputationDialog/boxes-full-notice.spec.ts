import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../../testing/html';
import { BoxesFullNoticeComponent } from './boxes-full-notice';

describe('BoxesFullNoticeComponent', () => {
  it('tells why, and closes with its button or Escape', async () => {
    const fixture = TestBed.createComponent(BoxesFullNoticeComponent);
    fixture.componentRef.setInput('sprites', ['/mew.png']);
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    element.querySelector<HTMLElement>('[data-ok]')!.click();
    element.querySelector('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }));

    expect(closed).toHaveBeenCalledTimes(2);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });
});
