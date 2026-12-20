import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CAPTURES_URL, COPIES_URL } from '../services/capture.service';
import { FIRST_GENERATION_URL } from '../services/pokemon.service';
import { copyOf } from '../testing/captures';
import { snapshotHtml } from '../testing/html';
import { pokemonListResponse } from '../testing/pokemon';
import { storeSession } from '../testing/session';
import { BoxPickerComponent } from './box-picker';

describe('BoxPickerComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup() {
    storeSession();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(BoxPickerComponent);
    const picked = vi.fn();
    const closed = vi.fn();
    fixture.componentInstance.picked.subscribe(picked);
    fixture.componentInstance.closed.subscribe(closed);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(CAPTURES_URL).flush({ captures: [] });
    http.expectOne(COPIES_URL).flush({
      copies: [
        copyOf({ id: 1, pokemonId: 1, box: 1, slot: 0 }),
        copyOf({ id: 2, pokemonId: 2, box: 2, slot: 3, nickname: 'Ivy' }),
      ],
      boxSize: 30,
      boxes: 3,
    });
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse('bulbasaur', 'ivysaur'));
    await fixture.whenStable();
    return { fixture, element: fixture.nativeElement as HTMLElement, picked, closed };
  }

  it('shows the Pokémon of one box and goes round the boxes with the arrows', async () => {
    const { fixture, element } = await setup();
    const copies = () =>
      [...element.querySelectorAll('[data-copy]')].map((button) =>
        button.getAttribute('data-copy'),
      );
    const press = async (selector: string) => {
      element.querySelector<HTMLElement>(selector)!.click();
      await fixture.whenStable();
    };

    expect(copies()).toEqual(['1']);
    expect(snapshotHtml(element)).toMatchSnapshot();
    await press('[data-next-box]');
    expect(copies()).toEqual(['2']);
    expect(element.querySelector('[role="status"]')!.textContent).toContain('Box 2');
    await press('[data-previous-box]');
    await press('[data-previous-box]');
    expect(element.querySelector('[role="status"]')!.textContent).toContain('Box 3');
    expect(copies()).toEqual([]);
  });

  it('says which Pokémon was picked, or that it closed', async () => {
    const { element, picked, closed } = await setup();

    element.querySelector<HTMLElement>('[data-copy="1"]')!.click();
    element.querySelector<HTMLElement>('[data-close-x]')!.click();

    expect(picked).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }));
    expect(closed).toHaveBeenCalledTimes(1);
  });
});
