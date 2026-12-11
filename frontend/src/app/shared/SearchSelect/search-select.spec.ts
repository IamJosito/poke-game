import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../testing/html';
import { SearchSelectComponent, SELECT_PAGE, SelectOption } from './search-select';

const OPTIONS: SelectOption[] = Array.from({ length: 45 }, (_, index) => ({
  id: String(index + 1),
  label: `Pokémon ${index + 1}`,
}));

describe('SearchSelectComponent', () => {
  async function setup(options = OPTIONS) {
    const fixture = TestBed.createComponent(SearchSelectComponent);
    fixture.componentRef.setInput('options', options);
    fixture.componentRef.setInput('label', 'Pokémon');
    fixture.componentRef.setInput('placeholder', 'Choose a Pokémon');
    const selected: SelectOption[] = [];
    fixture.componentInstance.selected.subscribe((option) => {
      selected.push(option);
      fixture.componentRef.setInput('value', option.id);
    });
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const input = element.querySelector<HTMLInputElement>('input')!;
    const list = () => element.querySelector<HTMLElement>('[role="listbox"]');
    const shown = () =>
      [...element.querySelectorAll('[role="option"]')].map((option) => option.textContent?.trim());
    const status = () => element.querySelector('[data-select-status]')?.textContent?.trim();
    const key = async (name: string) => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: name, cancelable: true }));
      await fixture.whenStable();
    };
    const type = async (text: string) => {
      input.value = text;
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    return { fixture, element, input, list, shown, status, key, type, selected };
  }

  it('opens over the page with the first options and adds more when scrolled to its end', async () => {
    const { fixture, element, input, list, shown, status } = await setup();
    expect(list()).toBeNull();

    input.dispatchEvent(new Event('focus'));
    await fixture.whenStable();
    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(shown()).toHaveLength(SELECT_PAGE);
    expect(status()).toBe(`Showing ${SELECT_PAGE} of 45`);
    expect(snapshotHtml(element)).toMatchSnapshot();

    const listbox = list()!;
    Object.defineProperties(listbox, {
      scrollHeight: { value: 1000 },
      clientHeight: { value: 200 },
    });
    listbox.scrollTop = 100;
    listbox.dispatchEvent(new Event('scroll'));
    await fixture.whenStable();
    expect(shown()).toHaveLength(SELECT_PAGE);

    listbox.scrollTop = 780;
    listbox.dispatchEvent(new Event('scroll'));
    await fixture.whenStable();
    expect(shown()).toHaveLength(SELECT_PAGE * 2);
  });

  it('searches what is typed in the field and picks an option', async () => {
    const { fixture, input, shown, status, type, selected, list } = await setup();

    await type('pokémon 4');
    expect(shown()).toEqual([
      'Pokémon 4',
      'Pokémon 40',
      'Pokémon 41',
      'Pokémon 42',
      'Pokémon 43',
      'Pokémon 44',
      'Pokémon 45',
    ]);

    (fixture.nativeElement as HTMLElement)
      .querySelectorAll<HTMLButtonElement>('[role="option"]')[1]
      .click();
    await fixture.whenStable();
    expect(selected.map(({ id }) => id)).toEqual(['40']);
    expect(list()).toBeNull();
    expect(input.value).toBe('Pokémon 40');

    await type('mewtwo');
    expect(shown()).toEqual([]);
    expect(status()).toBe('Nothing matches');
  });

  it('is used from the keyboard', async () => {
    const { input, key, list, selected, type, fixture } = await setup();

    await key('ArrowDown');
    expect(list()).not.toBeNull();
    await key('ArrowDown');
    await key('ArrowDown');
    await key('ArrowUp');
    expect(input.getAttribute('aria-activedescendant')).toMatch(/-1$/);
    await key('Enter');
    expect(selected.map(({ id }) => id)).toEqual(['2']);
    expect(list()).toBeNull();

    // Enter with the list closed does nothing; Escape closes it
    await key('Enter');
    expect(selected).toHaveLength(1);
    await type('Pokémon');
    await key('Escape');
    expect(list()).toBeNull();
    await key('Escape');

    // Going down to the last option shown brings the next ones
    await key('ArrowDown');
    for (let step = 0; step < SELECT_PAGE; step++) {
      await key('ArrowDown');
    }
    expect(fixture.nativeElement.querySelectorAll('[role="option"]')).toHaveLength(SELECT_PAGE * 2);
  });

  it('closes with its button and when the focus leaves it', async () => {
    const { fixture, element, list, input } = await setup();
    const toggle = element.querySelector<HTMLButtonElement>('button')!;

    toggle.click();
    await fixture.whenStable();
    expect(list()).not.toBeNull();
    toggle.click();
    await fixture.whenStable();
    expect(list()).toBeNull();

    input.dispatchEvent(new Event('focus'));
    await fixture.whenStable();
    element.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: toggle }));
    await fixture.whenStable();
    expect(list()).not.toBeNull();
    element.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
    await fixture.whenStable();
    expect(list()).toBeNull();
  });
});
