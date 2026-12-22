import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../testing/html';
import { SelectMenuComponent } from './select-menu';

const OPTIONS = [
  { id: 'overgrow', label: 'Overgrow' },
  { id: 'chlorophyll', label: 'Chlorophyll', hint: 'Doubles the speed under the sun.' },
];

describe('SelectMenuComponent', () => {
  async function setup() {
    const fixture = TestBed.createComponent(SelectMenuComponent);
    fixture.componentRef.setInput('options', OPTIONS);
    fixture.componentRef.setInput('label', 'Ability');
    fixture.componentRef.setInput('value', 'overgrow');
    const selected: string[] = [];
    fixture.componentInstance.selected.subscribe((id) => selected.push(id));
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const trigger = element.querySelector<HTMLButtonElement>('[data-select-trigger]')!;
    const list = () => element.querySelector<HTMLElement>('[role="listbox"]');
    const press = async (target: HTMLElement, key: string) => {
      target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      await fixture.whenStable();
    };
    const open = async () => {
      trigger.click();
      await fixture.whenStable();
    };
    return { fixture, element, trigger, list, press, open, selected };
  }

  it('opens its options and picks the one clicked', async () => {
    const { fixture, element, trigger, list, open, selected } = await setup();
    expect(trigger.textContent!.trim()).toBe('Overgrow');
    await open();
    // The number of the list depends on how many came before it
    expect(snapshotHtml(element).replace(/select-menu-\d+/g, 'select-menu')).toMatchSnapshot();

    element.querySelector<HTMLElement>('[data-option="chlorophyll"]')!.click();
    await fixture.whenStable();
    expect(selected).toEqual(['chlorophyll']);
    expect(list()).toBeNull();
  });

  it('says what an option does under its name', async () => {
    const { element, open } = await setup();
    await open();
    expect([...element.querySelectorAll('[data-hint]')].map((hint) => hint.textContent)).toEqual([
      'Doubles the speed under the sun.',
    ]);
  });

  it('is used from the keyboard', async () => {
    const { trigger, list, press, selected } = await setup();
    await press(trigger, 'ArrowDown');
    await press(list()!, 'End');
    await press(list()!, 'Home');
    await press(list()!, 'ArrowDown');
    await press(list()!, 'ArrowUp');
    await press(list()!, 'ArrowDown');
    await press(list()!, 'Enter');
    expect(selected).toEqual(['chlorophyll']);

    await press(trigger, 'ArrowUp');
    await press(list()!, 'Escape');
    expect(list()).toBeNull();

    await press(trigger, 'ArrowDown');
    await press(list()!, 'Tab');
    expect(list()).toBeNull();
    expect(selected).toHaveLength(1);
  });

  it('closes on a press outside or on its own pill', async () => {
    const { fixture, list, open } = await setup();
    await open();
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await fixture.whenStable();
    expect(list()).toBeNull();

    await open();
    await open();
    expect(list()).toBeNull();
  });

  it('floats under its pill, or over it when there is more room there', async () => {
    const { fixture, trigger, list, open } = await setup();
    let top = 100;
    trigger.getBoundingClientRect = () =>
      ({ left: 900, width: 150, top, bottom: top + 40 }) as DOMRect;
    const view = document.documentElement;
    vi.spyOn(view, 'clientWidth', 'get').mockReturnValue(1000);
    vi.spyOn(view, 'clientHeight', 'get').mockReturnValue(800);

    await open();
    expect(list()!.getAttribute('popover')).toBe('manual');
    // Wider than the pill, and kept inside the window
    expect(list()!.style.width).toBe('280px');
    expect(list()!.style.left).toBe('712px');
    expect(list()!.style.top).toBe('146px');

    top = 740;
    window.dispatchEvent(new Event('scroll'));
    await fixture.whenStable();
    expect(list()!.style.top).toBe('auto');
    expect(list()!.style.bottom).toBe('66px');
  });
});
