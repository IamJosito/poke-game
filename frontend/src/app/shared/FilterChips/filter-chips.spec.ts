import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../testing/html';
import { FilterChipsComponent, fitCount } from './filter-chips';

const OPTIONS = ['Balls', 'Berries', 'Coins', 'Pokémon'].map((label) => ({ id: label, label }));

describe('fitCount', () => {
  it('shows every chip when the line holds them, or before anything is measured', () => {
    expect(fitCount([100, 100], 100, 208)).toBe(2);
    expect(fitCount([0, 0], 0, 0)).toBe(2);
  });

  it('leaves room for the button, and one chip at least', () => {
    expect(fitCount([100, 100, 100], 80, 300)).toBe(2);
    expect(fitCount([100, 100, 100], 80, 90)).toBe(1);
  });
});

describe('FilterChipsComponent', () => {
  afterEach(() => {
    Reflect.deleteProperty(HTMLElement.prototype, 'offsetWidth');
    Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth');
  });

  /** The test DOM lays nothing out: every chip is 100 wide in a line of [available] */
  async function setup(available: number, selected = 'Balls') {
    for (const [property, value] of [
      ['offsetWidth', 100],
      ['clientWidth', available],
    ] as const) {
      Object.defineProperty(HTMLElement.prototype, property, {
        configurable: true,
        get: () => value,
      });
    }
    const fixture = TestBed.createComponent(FilterChipsComponent);
    fixture.componentRef.setInput('options', OPTIONS);
    fixture.componentRef.setInput('selected', selected);
    fixture.componentRef.setInput('label', 'Kind');
    const chosen = vi.fn();
    fixture.componentInstance.chosen.subscribe(chosen);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const shown = () =>
      [...element.querySelectorAll('[data-filter]')].map((chip) => chip.textContent!.trim());
    const more = () => element.querySelector<HTMLButtonElement>('[data-more-filters]');
    const click = async (chip: HTMLElement) => {
      chip.click();
      await fixture.whenStable();
    };
    return { element, shown, more, click, chosen };
  }

  it('shows every filter when they fit in a line', async () => {
    const { element, shown, more, click, chosen } = await setup(1000);
    expect(shown()).toEqual(['Balls', 'Berries', 'Coins', 'Pokémon']);
    expect(more()).toBeNull();
    await click(element.querySelector<HTMLElement>('[data-filter="Coins"]')!);
    expect(chosen).toHaveBeenCalledWith('Coins');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('keeps the rest behind «More filters», the chosen one always in sight', async () => {
    const { shown, more, click } = await setup(340, 'Pokémon');
    expect(shown()).toEqual(['Balls', 'Pokémon']);
    expect(more()!.textContent!.trim()).toBe('More filters (2)');

    await click(more()!);
    expect(shown()).toEqual(['Balls', 'Berries', 'Coins', 'Pokémon']);
    expect(more()!.textContent!.trim()).toBe('Fewer filters');
    expect(more()!.getAttribute('aria-expanded')).toBe('true');
  });
});
