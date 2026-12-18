import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AdminResource } from '../../models/admin.model';
import { FIRST_GENERATION_URL } from '../../services/pokemon.service';
import { snapshotHtml } from '../../testing/html';
import { pokemonListResponse } from '../../testing/pokemon';
import { BatchLinesComponent } from './batch-lines';

describe('BatchLinesComponent', () => {
  async function setup(resources: AdminResource[]) {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(BatchLinesComponent);
    fixture.componentRef.setInput('resources', resources);
    fixture.componentRef.setInput('labelledBy', 'heading');
    const changed = vi.fn((next: AdminResource[]) =>
      fixture.componentRef.setInput('resources', next),
    );
    fixture.componentInstance.changed.subscribe(changed);
    const element = fixture.nativeElement as HTMLElement;
    TestBed.tick();
    TestBed.inject(HttpTestingController)
      .expectOne(FIRST_GENERATION_URL)
      .flush(pokemonListResponse('bulbasaur'));
    await fixture.whenStable();
    const click = async (selector: string) => {
      element.querySelector<HTMLButtonElement>(selector)!.click();
      await fixture.whenStable();
    };
    return { fixture, element, changed, click };
  }

  it('changes a quantity within its limits and takes a line out', async () => {
    const { fixture, element, changed, click } = await setup([
      { itemId: 'poke-ball', quantity: 10 },
      { currency: 'pokedollars', quantity: 5 },
    ]);
    expect(snapshotHtml(element)).toMatchSnapshot();

    await click('[data-line="item:poke-ball"] [data-step="100"]');
    expect(changed).toHaveBeenLastCalledWith([
      { itemId: 'poke-ball', quantity: 110 },
      { currency: 'pokedollars', quantity: 5 },
    ]);
    await click('[data-line="currency:pokedollars"] [data-step="-10"]');
    expect(changed.mock.lastCall![0][1].quantity).toBe(1);

    const field = element.querySelector<HTMLInputElement>('[data-quantity]')!;
    field.value = 'abc';
    field.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(field.value).toBe('1');

    await click('[data-line="item:poke-ball"] [data-take-out]');
    expect(changed).toHaveBeenLastCalledWith([{ currency: 'pokedollars', quantity: 1 }]);
  });

  it('sets the level of each Pokémon line, or of all of them at once, within its limits', async () => {
    const { fixture, element, changed } = await setup([
      { pokemonId: 1, shiny: false, level: 5, quantity: 2 },
      { pokemonId: 4, shiny: true, level: 5, quantity: 1 },
      { itemId: 'poke-ball', quantity: 10 },
    ]);
    const levels = () =>
      [...element.querySelectorAll<HTMLInputElement>('[data-level]')].map((field) => field.value);
    expect(levels()).toEqual(['5', '5']);
    expect(snapshotHtml(element)).toMatchSnapshot();

    const first = element.querySelector<HTMLInputElement>(
      '[data-line="pokemon:1:false:5"] [data-level]',
    )!;
    first.value = '500';
    first.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(changed).toHaveBeenLastCalledWith([
      { pokemonId: 1, shiny: false, level: 100, quantity: 2 },
      { pokemonId: 4, shiny: true, level: 5, quantity: 1 },
      { itemId: 'poke-ball', quantity: 10 },
    ]);
    expect(levels()).toEqual(['100', '5']);

    const all = element.querySelector<HTMLInputElement>('[data-all-level]')!;
    all.value = '20';
    all.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(changed).toHaveBeenLastCalledWith([
      { pokemonId: 1, shiny: false, level: 20, quantity: 2 },
      { pokemonId: 4, shiny: true, level: 20, quantity: 1 },
      { itemId: 'poke-ball', quantity: 10 },
    ]);
    expect(levels()).toEqual(['20', '20']);
  });
});
