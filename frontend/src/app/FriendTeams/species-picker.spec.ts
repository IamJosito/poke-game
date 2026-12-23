import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { loadCatalog } from '../catalog/pokedex-catalog';
import { FIRST_GENERATION_URL } from '../services/pokemon.service';
import { snapshotHtml } from '../testing/html';
import { pokemonListResponse } from '../testing/pokemon';
import { SpeciesPickerComponent } from './species-picker';

describe('SpeciesPickerComponent', () => {
  async function setup(answer = true) {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const catalog = await loadCatalog();
    const fixture = TestBed.createComponent(SpeciesPickerComponent);
    fixture.componentRef.setInput('catalog', catalog);
    fixture.componentRef.setInput('message', 'Any of them');
    fixture.componentRef.setInput('current', 1);
    fixture.componentRef.setInput('taken', [1, 2]);
    const picked = vi.fn();
    const closed = vi.fn();
    fixture.componentInstance.picked.subscribe(picked);
    fixture.componentInstance.closed.subscribe(closed);
    TestBed.tick();
    const request = TestBed.inject(HttpTestingController).expectOne(FIRST_GENERATION_URL);
    const list = pokemonListResponse('bulbasaur', 'ivysaur', 'venusaur', 'charmander');
    if (answer) {
      request.flush(list);
      await fixture.whenStable();
    }
    const element = fixture.nativeElement as HTMLElement;
    const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
      element.querySelector<T>(selector)!;
    const click = async (selector: string) => {
      find(selector).click();
      await fixture.whenStable();
    };
    const search = async (text: string) => {
      const input = find<HTMLInputElement>('[data-search]');
      input.value = text;
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    const shown = () =>
      [...element.querySelectorAll('[data-species]')].map((row) =>
        Number(row.getAttribute('data-species')),
      );
    return { fixture, element, find, click, search, shown, picked, closed, request };
  }

  it('greys out those of the team and says who is chosen', async () => {
    const { element, find, click, picked } = await setup();

    expect(find<HTMLButtonElement>('[data-species="1"]').disabled).toBe(true);
    expect(find('[data-species="1"] small').textContent).toBe('Current');
    expect(find('[data-species="2"] small').textContent).toBe('In the team');
    expect(find<HTMLButtonElement>('[data-pick]').disabled).toBe(true);
    expect(snapshotHtml(element)).toMatchSnapshot();

    await click('[data-species="4"]');
    expect(find('[data-pick]').textContent!.trim()).toBe('Choose Charmander');
    expect(picked).not.toHaveBeenCalled();
    await click('[data-pick]');
    expect(picked).toHaveBeenCalledWith(4);
  });

  it('finds them by name, by number and by type', async () => {
    const { find, click, search, shown } = await setup();
    expect(shown()).toEqual([1, 2, 3, 4]);

    await search(' SAUR ');
    expect(shown()).toEqual([1, 2, 3]);
    await search('#003');
    expect(shown()).toEqual([3]);
    await search('');
    await click('[data-type="fire"]');
    expect(shown()).toEqual([4]);

    // One that is no longer on screen is not chosen either
    await click('[data-species="4"]');
    await click('[data-type="grass"]');
    expect(find<HTMLButtonElement>('[data-pick]').disabled).toBe(true);
    await search('togepi');
    expect(find('[data-no-match]').textContent!.trim()).toBe('No Pokémon matches.');
  });

  it('waits for the names, and says when they do not come', async () => {
    const { fixture, find, request } = await setup(false);
    expect(find('[data-no-match]').textContent!.trim()).toBe('Loading Pokémon...');

    request.flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    expect(find('[data-no-match]').textContent).not.toContain('No Pokémon matches.');
  });

  it('closes with the cross, Cancel and Escape', async () => {
    const { find, click, closed } = await setup();
    await click('[data-close-x]');
    await click('[data-cancel]');
    find('dialog').dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(closed).toHaveBeenCalledTimes(3);
  });
});
