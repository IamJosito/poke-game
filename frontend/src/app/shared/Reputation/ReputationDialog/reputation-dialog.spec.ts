import { TestBed } from '@angular/core/testing';
import { Reputation } from '../../../models/reputation.model';
import { snapshotHtml } from '../../../testing/html';
import { ReputationDialogComponent } from './reputation-dialog';

describe('ReputationDialogComponent', () => {
  async function setup(reputation: Reputation) {
    const fixture = TestBed.createComponent(ReputationDialogComponent);
    fixture.componentRef.setInput('reputation', reputation);
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const text = (selector: string) =>
      element.querySelector(selector)!.textContent!.replace(/\s+/g, ' ').trim();
    return { element, closed, text };
  }

  it('tells the level, the points missing and what each rarity gives', async () => {
    const { element, text } = await setup({
      level: 2,
      points: 30,
      next: 100,
      locked: false,
      saved: 12,
    });

    expect(text('[data-next]')).toBe('70 points to reach level 3.');
    expect(text('[data-saved]')).toBe('12 points saved.');
    expect(text('[data-rarity="common"]')).toBe('Common+10');
    expect(text('[data-rarity="uncommon"]')).toBe('Uncommon+25');
    expect(text('[data-rarity="rare"]')).toBe('Rare+50');
    expect(text('[data-rarity="legendary"]')).toBe('Legendary+100');
    expect(element.querySelector('[data-locked-info]')).toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('says so when it is locked', async () => {
    const { element, text } = await setup({
      level: 5,
      points: 0,
      next: null,
      locked: true,
      saved: 0,
    });

    expect(text('[data-next]')).toBe('You have reached the highest level.');
    expect(element.querySelector('[data-saved]')).toBeNull();
    expect(element.querySelector('[data-locked-info]')).not.toBeNull();
    expect(element.querySelector('[data-locked="true"]')).not.toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('closes with the button, the cross, Escape or a click outside, but not one inside', async () => {
    const { element, closed } = await setup({
      level: 1,
      points: 0,
      next: 50,
      locked: false,
      saved: 0,
    });
    const dialog = element.querySelector('dialog')!;
    vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue({
      left: 100,
      right: 300,
      top: 100,
      bottom: 300,
    } as DOMRect);
    const mouse = (target: Element, type: string, clientX: number, clientY: number) =>
      target.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX, clientY }));

    mouse(dialog, 'pointerdown', 200, 200);
    mouse(dialog, 'click', 200, 200);
    expect(closed).not.toHaveBeenCalled();

    mouse(dialog, 'pointerdown', 50, 50);
    mouse(dialog, 'click', 50, 50);
    expect(closed).toHaveBeenCalledTimes(1);

    element.querySelector<HTMLElement>('[data-close]')!.click();
    element.querySelector<HTMLElement>('[data-close-x]')!.click();
    const cancel = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(closed).toHaveBeenCalledTimes(4);
  });
});
