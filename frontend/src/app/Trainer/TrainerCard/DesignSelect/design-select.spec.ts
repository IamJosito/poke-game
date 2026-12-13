import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../../testing/html';
import { CARD_STYLES } from '../../catalog/catalog';
import { DesignOption, DesignSelectComponent } from './design-select';

const OPTIONS: DesignOption[] = CARD_STYLES.map((style) => ({
  style,
  price: style.price,
  inUse: style.id === 'journal',
  locked: !['classic', 'journal'].includes(style.id),
}));

describe('DesignSelectComponent', () => {
  async function setup(selected = 'journal') {
    const fixture = TestBed.createComponent(DesignSelectComponent);
    fixture.componentRef.setInput('options', OPTIONS);
    fixture.componentRef.setInput('selected', selected);
    const picked = vi.fn();
    fixture.componentInstance.picked.subscribe(picked);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    const trigger = () =>
      element.querySelector<HTMLButtonElement>('[data-testid="design-select"]')!;
    const list = () => element.querySelector<HTMLElement>('[role="listbox"]');
    const key = async (target: HTMLElement, name: string) => {
      const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
      target.dispatchEvent(event);
      await fixture.whenStable();
      return event;
    };
    const open = async () => {
      trigger().click();
      await fixture.whenStable();
    };
    return { fixture, element, trigger, list, key, open, picked };
  }

  afterEach(() => document.body.replaceChildren());

  it('is a white pill with the name of the design on the card, closed at first', async () => {
    const { trigger, list } = await setup('passport');

    expect(trigger().textContent!.trim()).toBe('Passport');
    expect(trigger().getAttribute('aria-haspopup')).toBe('listbox');
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
    expect(trigger().classList).toContain('design-select');
    expect(list()).toBeNull();
  });

  it('lists every design, saying which one is in use and the price of the locked ones', async () => {
    const { element, trigger, list, open } = await setup();

    await open();

    expect(trigger().getAttribute('aria-expanded')).toBe('true');
    expect(trigger().getAttribute('aria-controls')).toBe(list()!.id);
    const options = [...list()!.querySelectorAll('[role="option"]')].map((option) =>
      [...option.children].map((part) => part.textContent!.trim()).join(' '),
    );
    expect(options).toEqual([
      'Classic',
      'Adventure journal In use ✓',
      'Passport 🔒 ₽3,000',
      'Retro pixel 🔒 ₽4,000',
      'League pass 🔒 ₽5,000',
      'Hologram 🔒 ₽6,000',
      'Collector 🔒 ₽8,000',
    ]);
    expect(list()!.querySelector('[aria-selected="true"]')!.getAttribute('data-design')).toBe(
      'journal',
    );
    await vi.waitFor(() => expect(document.activeElement).toBe(list()));
    // The list id comes from a counter shared by every test file, so it is left out
    expect(snapshotHtml(element).replace(/design-list-\d+/g, 'design-list')).toMatchSnapshot();
  });

  it('picks a design with a click and closes', async () => {
    const { list, open, picked } = await setup();

    await open();
    list()!.querySelector<HTMLElement>('[data-design="hologram"]')!.click();

    expect(picked).toHaveBeenCalledWith('hologram');
    await vi.waitFor(() => expect(list()).toBeNull());
  });

  it('works from the keyboard: arrows, Home, End and Enter', async () => {
    const { trigger, list, key, picked } = await setup('classic');

    await key(trigger(), 'ArrowDown');
    const active = () => list()!.getAttribute('aria-activedescendant');
    const activeDesign = () => list()!.querySelector(`#${active()}`)!.getAttribute('data-design');
    expect(activeDesign()).toBe('classic');

    await key(list()!, 'ArrowDown');
    await key(list()!, 'ArrowDown');
    expect(activeDesign()).toBe('passport');
    await key(list()!, 'ArrowUp');
    expect(activeDesign()).toBe('journal');
    await key(list()!, 'End');
    expect(activeDesign()).toBe('collector');
    await key(list()!, 'ArrowDown');
    expect(activeDesign()).toBe('collector');
    await key(list()!, 'Home');
    await key(list()!, 'ArrowUp');
    expect(activeDesign()).toBe('classic');
    await key(list()!, 'ArrowDown');
    await key(list()!, 'Enter');

    expect(picked).toHaveBeenCalledWith('journal');
    expect(list()).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it('closes with Escape without closing the card under it, and with Tab or a click outside', async () => {
    const { trigger, list, key, open, picked } = await setup();
    const cardEscape = vi.fn();
    document.body.addEventListener('keydown', cardEscape);

    await open();
    const escape = await key(list()!, 'Escape');
    expect(escape.defaultPrevented).toBe(true);
    expect(cardEscape).not.toHaveBeenCalled();
    expect(list()).toBeNull();
    expect(document.activeElement).toBe(trigger());

    await open();
    await key(list()!, 'Tab');
    expect(list()).toBeNull();

    await open();
    trigger().dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(list()).not.toBeNull();
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await vi.waitFor(() => expect(list()).toBeNull());

    // Pressing the pill again closes it, and a key that does nothing leaves it as it is
    await open();
    await key(list()!, 'a');
    expect(list()).not.toBeNull();
    await open();
    expect(list()).toBeNull();
    await key(trigger(), 'Enter');
    expect(picked).not.toHaveBeenCalled();
    document.body.removeEventListener('keydown', cardEscape);
  });
});
