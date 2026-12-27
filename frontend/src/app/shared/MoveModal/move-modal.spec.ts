import { TestBed } from '@angular/core/testing';
import { PokedexCatalog } from '../../catalog/pokedex-catalog';
import { loadWholeCatalog } from '../../testing/catalog';
import { snapshotHtml } from '../../testing/html';
import { MoveModalComponent } from './move-modal';

/** As `learnableMoves` gives them */
const MOVES = [
  { id: 'tackle', method: 'level', level: 1 },
  { id: 'growl', method: null, level: null },
  { id: 'vine-whip', method: 'machine', level: null },
  { id: 'ember', method: 'level', level: 0 },
];

describe('MoveModalComponent', () => {
  let catalog: PokedexCatalog;

  beforeAll(async () => {
    catalog = await loadWholeCatalog();
  });

  function setup(inputs: Record<string, unknown> = {}) {
    const fixture = TestBed.createComponent(MoveModalComponent);
    fixture.componentRef.setInput('catalog', catalog);
    fixture.componentRef.setInput('moves', MOVES);
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    const picked = vi.fn();
    const closed = vi.fn();
    fixture.componentInstance.picked.subscribe(picked);
    fixture.componentInstance.closed.subscribe(closed);
    TestBed.tick();
    const element = fixture.nativeElement as HTMLElement;
    const ids = () =>
      [...element.querySelectorAll('[data-move]')].map((row) => row.getAttribute('data-move'));
    const write = (text: string) => {
      const input = element.querySelector<HTMLInputElement>('[data-move-search]')!;
      input.value = text;
      input.dispatchEvent(new Event('input'));
      TestBed.tick();
    };
    return { fixture, element, picked, closed, ids, write };
  }

  it('lists the moves with their type, class, power, accuracy, PP and description', () => {
    const { element, ids } = setup({ selected: 'growl' });

    expect(ids()).toEqual(['ember', 'growl', 'tackle', 'vine-whip']);
    const tackle = element.querySelector('[data-move="tackle"]')!.textContent!;
    expect(tackle).toContain('Tackle');
    expect(tackle).toContain('Normal');
    expect(tackle).toContain('Physical');
    expect(tackle).toContain('Pow. 40');
    expect(element.querySelector('[data-move="growl"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(element.querySelector('[data-move="growl"]')!.textContent).toContain('Acc. 100');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('searches without accents or capitals and filters by type, keeping the empty place', () => {
    const { element, ids, write } = setup();

    write('  VINE ');
    expect(ids()).toEqual(['vine-whip']);
    write('');
    element.querySelector<HTMLElement>('[data-filter="fire"]')!.click();
    TestBed.tick();
    expect(ids()).toEqual(['ember']);
    write('zzz');
    expect(element.querySelector('[data-move-none]')).not.toBeNull();
    expect(element.querySelector('[data-move-empty]')).not.toBeNull();
  });

  it('says how each move is learnt and filters by it, starting again from the top', () => {
    const { element, ids } = setup();
    const way = (id: string) =>
      element.querySelector(`[data-move="${id}"] [data-move-way]`)!.textContent;
    const filter = (id: string) =>
      element.querySelector<HTMLElement>(`[data-method-filters] [data-filter="${id}"]`);

    expect(['tackle', 'growl', 'vine-whip', 'ember'].map(way)).toEqual([
      'Level 1',
      'Already known',
      'TM',
      'On evolving',
    ]);
    // Only the ways there is some move of
    expect(filter('egg')).toBeNull();
    const list = element.querySelector('ul')!;
    list.scrollTop = 300;
    filter('machine')!.click();
    TestBed.tick();
    expect(ids()).toEqual(['vine-whip']);
    expect(list.scrollTop).toBe(0);
    filter('level')!.click();
    TestBed.tick();
    expect(ids()).toEqual(['ember', 'tackle']);
  });

  it('has no filter by the way of learning when there is only one', () => {
    const { element } = setup({ moves: MOVES.slice(0, 1) });

    expect(element.querySelector('[data-method-filters]')).toBeNull();
  });

  it('says which move was picked, the empty place or that it closed', () => {
    const { element, picked, closed } = setup({ taken: ['growl'] });

    element.querySelector<HTMLElement>('[data-move="tackle"]')!.click();
    element.querySelector<HTMLElement>('[data-move-empty]')!.click();
    expect(picked.mock.calls).toEqual([['tackle'], [null]]);
    expect(element.querySelector<HTMLButtonElement>('[data-move="growl"]')!.disabled).toBe(true);

    element.querySelector<HTMLElement>('[data-close-x]')!.click();
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('can leave out the empty place', () => {
    const { element } = setup({ allowEmpty: false });

    expect(element.querySelector('[data-move-empty]')).toBeNull();
  });
});
