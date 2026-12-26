import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../testing/html';
import { APP_VERSION } from '../version';
import { PatchNotesComponent } from './patch-notes.component';
import { PatchNotesService } from './patch-notes.service';
import { RELEASES } from './releases';

describe('PatchNotesComponent', () => {
  async function setup() {
    const fixture = TestBed.createComponent(PatchNotesComponent);
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    return { fixture, element, closed, dialog: element.querySelector('dialog')! };
  }

  it('lists what each version brought', async () => {
    const { element } = await setup();

    expect(element.querySelectorAll('article')).toHaveLength(RELEASES.length);
    expect(element.querySelector('h2')?.textContent).toContain('Patch notes');
    expect(element.querySelector('[data-testid="announcement"]')).toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('says which version it was updated to when the update opened it', async () => {
    TestBed.inject(PatchNotesService).announced.set(true);

    const { element } = await setup();

    expect(element.querySelector('[data-testid="announcement"]')?.textContent).toContain(
      APP_VERSION,
    );
  });

  it('closes with the button, the backdrop and Escape', async () => {
    const { element, closed, dialog } = await setup();

    element.querySelector<HTMLButtonElement>('button[aria-label="Close"]')!.click();
    element.querySelector<HTMLButtonElement>('[data-close-notes]')!.click();
    expect(closed).toHaveBeenCalledTimes(2);

    dialog.click();
    expect(closed).toHaveBeenCalledTimes(3);

    const escape = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(escape);
    expect(closed).toHaveBeenCalledTimes(4);
    expect(escape.defaultPrevented).toBe(true);

    element.querySelector('article')!.click();
    expect(closed).toHaveBeenCalledTimes(4);
  });
});
