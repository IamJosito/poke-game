import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { loadBreeding } from '../../catalog/breeding';
import { BREEDING_LOADER } from '../../Idle/Daycare/breeding-loader';
import { LanguageService } from '../../services/language.service';
import { daycareSpecies } from '../../testing/daycare-setup';
import { snapshotHtml } from '../../testing/html';
import { POKEMON_LIST_URL } from '../../services/pokemon.service';
import { BreedingCardComponent } from './breeding-card';

describe('BreedingCardComponent', () => {
  afterEach(() => vi.restoreAllMocks());

  async function setup(pokemonId: number, femaleRatio: number | null = 0.5, loader = loadBreeding) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: BREEDING_LOADER, useValue: loader },
      ],
    });
    TestBed.inject(LanguageService).use('en');
    const fixture = TestBed.createComponent(BreedingCardComponent);
    fixture.componentRef.setInput('pokemonId', pokemonId);
    fixture.componentRef.setInput('femaleRatio', femaleRatio);
    const element = fixture.nativeElement as HTMLElement;
    TestBed.tick();
    TestBed.inject(HttpTestingController)
      .match(POKEMON_LIST_URL)
      .forEach((request) => request.flush(daycareSpecies()));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('[data-breeding]')).not.toBeNull();
    });
    const rows = () =>
      [...element.querySelectorAll('.pg-kv b')].map((value) => value.textContent!.trim());
    return { element, fixture, rows };
  }

  it('tells the groups, who it breeds with and what hatches', async () => {
    const { element, rows } = await setup(4);

    expect(rows()).toEqual([
      'Monster · Dragon',
      'The other sex of its group, or Ditto',
      'Charmander, after 4 battles',
    ]);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it.each([
    [172, 0.5, 'Nobody: it is a baby'],
    [144, null, 'Nobody: legendaries do not breed'],
    [201, null, 'Nobody'],
    [132, null, 'Anyone that breeds, except another Ditto'],
  ])('says who the species %i breeds with', async (id, ratio, partner) => {
    const { rows } = await setup(id, ratio);

    expect(rows()[1]).toBe(partner);
    expect(rows()).toHaveLength(2);
  });

  it('sends those without gender to Ditto', async () => {
    const { rows } = await setup(81, null);

    expect(rows()[1]).toBe('Only with Ditto');
  });

  it('names both species that may hatch', async () => {
    const { rows } = await setup(32);

    expect(rows()[2]).toMatch(/^Nidoran♀ or Nidoran♂, after \d+ battles$/);
  });

  it('offers to try again when the data do not arrive', async () => {
    const load = vi.fn(loadBreeding).mockRejectedValueOnce(new Error('offline'));
    const { element, fixture, rows } = await setup(4, 0.5, load);
    expect(element.querySelector('[role="alert"]')).not.toBeNull();

    element.querySelector('button')!.click();

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(rows()).toHaveLength(3);
    });
    expect(load).toHaveBeenCalledTimes(2);
  });
});
