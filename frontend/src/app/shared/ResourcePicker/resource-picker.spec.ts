import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { FIRST_GENERATION_URL } from '../../services/pokemon.service';
import { snapshotHtml } from '../../testing/html';
import { pokemonListResponse } from '../../testing/pokemon';
import { ResourcePickerComponent } from './resource-picker';

describe('ResourcePickerComponent', () => {
  async function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(ResourcePickerComponent);
    TestBed.tick();
    TestBed.inject(HttpTestingController)
      .expectOne(FIRST_GENERATION_URL)
      .flush(pokemonListResponse('bulbasaur', 'ivysaur'));
    await fixture.whenStable();
    const added = vi.fn();
    const closed = vi.fn();
    fixture.componentInstance.added.subscribe(added);
    fixture.componentInstance.closed.subscribe(closed);
    const element = fixture.nativeElement as HTMLElement;
    const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
      element.querySelector<T>(selector)!;
    const click = async (selector: string) => {
      find(selector).click();
      await fixture.whenStable();
    };
    const search = async (text: string) => {
      const field = find<HTMLInputElement>('[data-search]');
      field.value = text;
      field.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    const tiles = () =>
      [...element.querySelectorAll('[data-tile]')].map((tile) => tile.getAttribute('data-tile'));
    return { element, find, click, search, tiles, added, closed };
  }

  it('keeps what was chosen in other filters and adds it with 10 of each', async () => {
    const { element, find, click, added } = await setup();
    expect(find<HTMLButtonElement>('[data-add]').disabled).toBe(true);
    expect(element.querySelector('[data-shiny]')).toBeNull();

    await click('[data-tile="item:great-ball"]');
    await click('[data-filter="coins"]');
    await click('[data-tile="currency:pokedollars"]');
    await click('[data-filter="pokemon"]');
    await click('[data-tile="pokemon:1:false"]');
    await click('[data-tile="pokemon:2:false"]');
    await click('[data-tile="pokemon:2:false"]');
    // The switch is for every Pokémon, chosen before or after
    await click('[data-shiny]');
    expect(find('[data-tile="pokemon:1:true"]').getAttribute('aria-pressed')).toBe('true');
    expect(find('[data-tile="pokemon:1:true"] img').getAttribute('src')).toContain('/shiny/1.png');
    expect(find('[data-count]').textContent).toContain('Selected: 3');
    expect(snapshotHtml(element)).toMatchSnapshot();

    await click('[data-add]');
    expect(added).toHaveBeenCalledWith([
      { itemId: 'great-ball', quantity: 10 },
      { currency: 'pokedollars', quantity: 10 },
      { pokemonId: 1, shiny: true, level: 5, quantity: 10 },
    ]);
  });

  it('searches every kind by name, and says when nothing matches', async () => {
    const { element, click, search, tiles } = await setup();
    await search('saur');
    expect(tiles()).toEqual(['pokemon:1:false', 'pokemon:2:false']);
    expect(element.querySelector('[data-shiny]')).not.toBeNull();

    await search('zzz');
    expect(tiles()).toEqual([]);
    expect(element.querySelector('[data-no-results]')).not.toBeNull();

    await click('[data-filter="berries"]');
    expect(tiles()[0]).toContain('-berry');
  });

  it('closes with its buttons or with Escape, adding nothing', async () => {
    const { find, click, added, closed } = await setup();
    await click('[data-cancel]');
    await click('[data-close-x]');
    find('dialog').dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(closed).toHaveBeenCalledTimes(3);
    expect(added).not.toHaveBeenCalled();
  });
});
