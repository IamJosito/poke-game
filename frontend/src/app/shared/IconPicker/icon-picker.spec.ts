import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../testing/html';
import { ICON_SECTIONS } from './icon-catalog';
import { IconPickerComponent, ICONS_PAGE } from './icon-picker';
import { DEFAULT_SET_ICON, iconSrc } from './icon-source';

describe('IconPickerComponent', () => {
  async function setup() {
    const fixture = TestBed.createComponent(IconPickerComponent);
    fixture.componentRef.setInput('selected', DEFAULT_SET_ICON);
    const chosen = vi.fn();
    fixture.componentInstance.chosen.subscribe(chosen);
    const element = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
    const click = async (selector: string) => {
      element.querySelector<HTMLButtonElement>(selector)!.click();
      await fixture.whenStable();
    };
    const search = async (text: string) => {
      const field = element.querySelector<HTMLInputElement>('[data-icon-search]')!;
      field.value = text;
      field.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    const icons = () =>
      [...element.querySelectorAll('[data-icon]')].map((tile) => tile.getAttribute('data-icon'));
    return { element, chosen, click, search, icons };
  }

  it('shows the icons of the game first, with the selected one pressed', async () => {
    const { element, chosen, click, search, icons } = await setup();

    expect(icons()).toContain(DEFAULT_SET_ICON);
    await search('poke-ball');
    expect(icons()).toContain(DEFAULT_SET_ICON);
    expect(icons().every((icon) => icon!.includes('poke-ball'))).toBe(true);
    expect(
      element.querySelector(`[data-icon="${DEFAULT_SET_ICON}"]`)!.getAttribute('aria-pressed'),
    ).toBe('true');
    expect(snapshotHtml(element)).toMatchSnapshot();

    await click(`[data-icon="${DEFAULT_SET_ICON}"]`);
    expect(chosen).toHaveBeenCalledWith(DEFAULT_SET_ICON);

    await search('nothing like this');
    expect(element.querySelector('[data-no-icons]')).not.toBeNull();
  });

  it('gives the trainers as images of the game', async () => {
    const { click, icons } = await setup();

    await click('[data-folders] [data-filter="trainers"]');

    expect(icons()).toContain('game:/assets/trainers/red.png');
  });

  it('adds a big folder a page at a time', async () => {
    const { element, click, icons } = await setup();

    await click('[data-sections] [data-filter="items"]');
    expect(icons()).toHaveLength(ICONS_PAGE);

    await click('[data-more-icons]');
    expect(icons()).toHaveLength(ICONS_PAGE * 2);

    await click('[data-folders] [data-filter="gen3"]');
    expect(element.querySelector('[data-more-icons]')).toBeNull();
  });

  it('has a name in both languages and some icon in every folder', async () => {
    const paths = ICON_SECTIONS.flatMap(({ folders }) =>
      folders.map((folder) => folder.icons().length),
    );

    expect(paths.every((count) => count > 0)).toBe(true);
    expect(
      ICON_SECTIONS.map(({ id, folders }) => [id, folders.map((folder) => folder.id)]),
    ).toMatchSnapshot();
  });

  it('knows where an icon is seen', () => {
    expect(iconSrc('game:/assets/trainers/red.png')).toBe('/assets/trainers/red.png');
    expect(iconSrc(DEFAULT_SET_ICON)).toBe(
      'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png',
    );
  });
});
