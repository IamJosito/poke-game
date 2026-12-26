import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../testing/html';
import { TooltipDirective } from './tooltip';
import { tooltipPosition } from './tooltip-position';

@Component({
  template: `<button type="button" [appTooltip]="text()">?</button>
    <dialog open>
      <button type="button" id="inside" aria-disabled="true" appTooltip="Full">+</button>
    </dialog>`,
  imports: [TooltipDirective],
})
class HostComponent {
  readonly text = signal('Pokédollars');
}

describe('TooltipDirective', () => {
  async function setup() {
    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
    const button = (fixture.nativeElement as HTMLElement).querySelector('button')!;
    const tooltip = () => document.body.querySelector<HTMLElement>('app-tooltip');
    const send = async (type: string) => {
      button.dispatchEvent(new Event(type));
      await fixture.whenStable();
    };
    return { fixture, button, tooltip, send };
  }

  it('shows its text in the body while the pointer is over, and describes the element', async () => {
    const { button, tooltip, send } = await setup();
    expect(tooltip()).toBeNull();

    await send('mouseenter');
    await send('mouseenter');
    expect(document.body.querySelectorAll('app-tooltip')).toHaveLength(1);
    expect(tooltip()!.getAttribute('role')).toBe('tooltip');
    expect(button.getAttribute('aria-describedby')).toBe(tooltip()!.id);
    expect(snapshotHtml(tooltip()!)).toMatchSnapshot();

    await send('mouseleave');
    expect(tooltip()).toBeNull();
    expect(button.getAttribute('aria-describedby')).toBeNull();
  });

  it('shows with the focus, and hides on blur, Escape, a scroll or when it goes away', async () => {
    const { fixture, tooltip, send } = await setup();

    for (const hide of ['focusout', 'keydown']) {
      await send('focusin');
      expect(tooltip()).not.toBeNull();
      if (hide === 'keydown') {
        (fixture.nativeElement as HTMLElement)
          .querySelector('button')!
          .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        await fixture.whenStable();
      } else {
        await send(hide);
      }
      expect(tooltip()).toBeNull();
    }

    await send('focusin');
    window.dispatchEvent(new Event('scroll'));
    await fixture.whenStable();
    expect(tooltip()).toBeNull();

    await send('focusin');
    fixture.destroy();
    expect(tooltip()).toBeNull();
  });

  it('goes in the dialog of its element, as a modal one covers the body', async () => {
    const { fixture, tooltip } = await setup();
    const inside = (fixture.nativeElement as HTMLElement).querySelector('#inside')!;

    inside.dispatchEvent(new Event('mouseenter'));
    await fixture.whenStable();

    expect(tooltip()!.parentElement).toBe(inside.closest('dialog'));
    expect(tooltip()!.textContent!.trim()).toBe('Full');
  });

  it('stays after a tap until the next one somewhere else', async () => {
    const { button, tooltip, send, fixture } = await setup();
    const press = async (target: EventTarget) => {
      target.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      await fixture.whenStable();
    };
    button.dispatchEvent(Object.assign(new Event('pointerenter'), { pointerType: 'touch' }));
    await send('mouseenter');
    await send('mouseleave');
    await press(button);
    expect(tooltip()).not.toBeNull();

    await press(document.body);
    expect(tooltip()).toBeNull();

    // A mouse, later on
    button.dispatchEvent(Object.assign(new Event('pointerenter'), { pointerType: 'mouse' }));
    await send('mouseenter');
    await send('mouseleave');
    expect(tooltip()).toBeNull();
  });

  it('shows nothing without a text', async () => {
    const { fixture, tooltip, send } = await setup();
    fixture.componentInstance.text.set('');
    await fixture.whenStable();

    await send('mouseenter');

    expect(tooltip()).toBeNull();
  });

  it('opens above when there is room, below when not, and never past the sides', () => {
    expect(tooltipPosition({ left: 400, top: 500, width: 80, bottom: 520 }, 100, 60)).toEqual({
      above: true,
      left: 390,
      top: 492,
      arrow: 50,
      origin: '50px 100%',
    });
    expect(tooltipPosition({ left: 0, top: 20, width: 20, bottom: 40 }, 100, 60)).toEqual({
      above: false,
      left: 8,
      top: 48,
      arrow: 2,
      origin: '2px 0',
    });
    const anchor = { left: 400, top: 500, width: 80, bottom: 520 };
    expect(tooltipPosition(anchor, 100, 60, true)).toMatchObject({ above: false, top: 528 });
  });
});
