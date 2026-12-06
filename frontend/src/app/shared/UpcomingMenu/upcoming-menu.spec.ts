import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../testing/html';
import { UpcomingMenuComponent } from './upcoming-menu';

describe('UpcomingMenuComponent', () => {
  async function setup() {
    const fixture = TestBed.createComponent(UpcomingMenuComponent);
    // Focus only moves to elements of the document
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const toggle = () => element.querySelector<HTMLButtonElement>(':scope > button')!;
    const panel = () => element.querySelector('#upcoming-menu');
    const press = async (target: HTMLElement) => {
      target.click();
      await fixture.whenStable();
    };
    return { fixture, element, toggle, panel, press };
  }

  afterEach(() => document.body.replaceChildren());

  it('unfolds what is coming without leaving the page, and folds it again', async () => {
    const { element, toggle, panel, press } = await setup();

    expect(panel()).toBeNull();
    expect(toggle().getAttribute('aria-expanded')).toBe('false');

    await press(toggle());

    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    expect(element.querySelectorAll('[data-minigames] li')).toHaveLength(2);
    const news = [...element.querySelectorAll('[data-news] li strong')];
    expect(news.map((name) => name.textContent!.trim())).toEqual([
      'Shop:',
      'Poké Ball inventory:',
      'More Pokémon:',
      'Market:',
      'Reputation:',
      'Shiny Pokémon:',
    ]);
    expect(snapshotHtml(element)).toMatchSnapshot();

    await press(toggle());
    expect(panel()).toBeNull();
  });

  it('folds when clicking elsewhere or pressing Escape, giving the focus back', async () => {
    const { fixture, toggle, panel, press } = await setup();

    await press(toggle());
    await press(document.body);
    expect(panel()).toBeNull();

    await press(toggle());
    toggle().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();

    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(toggle());

    // Escape with nothing unfolded changes nothing
    toggle().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(panel()).toBeNull();
  });
});
