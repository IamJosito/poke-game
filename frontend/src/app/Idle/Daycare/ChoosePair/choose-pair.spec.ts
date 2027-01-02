import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PokemonCopy } from '../../../models/capture.model';
import { CAPTURES_URL, COPIES_URL } from '../../../services/capture.service';
import { LanguageService } from '../../../services/language.service';
import { POKEMON_LIST_URL } from '../../../services/pokemon.service';
import { SoundService } from '../../../sound/sound.service';
import { boxed, daycareSpecies, flushLists } from '../../../testing/daycare-setup';
import { snapshotHtml } from '../../../testing/html';
import { settle } from '../../../testing/inventory';
import { storeSession } from '../../../testing/session';
import { ChoosePairComponent } from './choose-pair';

const CHARIZARD = boxed(1, 6, { gender: 'female', level: 42 });
const GYARADOS = boxed(2, 130, { gender: 'male', level: 31 });
const DITTO = boxed(3, 132, { level: 20 });
const COPIES: PokemonCopy[] = [
  CHARIZARD,
  GYARADOS,
  DITTO,
  boxed(4, 4, { gender: 'female', shiny: true }),
  boxed(5, 25, { gender: 'male' }),
  boxed(6, 81),
  boxed(7, 144),
  boxed(8, 172, { gender: 'female' }),
  boxed(9, 132),
  boxed(10, 147, { gender: 'male', teamSlot: 0, box: null, slot: null }),
  boxed(11, 147, { gender: 'male', working: true }),
  boxed(12, 147, { gender: 'male', working: true, atDaycare: true }),
  boxed(13, 147, { gender: 'male', reserved: true }),
  boxed(14, 201),
];

describe('ChoosePairComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  async function setup(copies: PokemonCopy[] | 'error' = COPIES) {
    storeSession();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    TestBed.inject(LanguageService).use('en');
    vi.spyOn(TestBed.inject(SoundService), 'play').mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(ChoosePairComponent);
    const chosen = vi.fn();
    const closed = vi.fn();
    fixture.componentInstance.chosen.subscribe(chosen);
    fixture.componentInstance.closed.subscribe(closed);
    const element = fixture.nativeElement as HTMLElement;
    const http = TestBed.inject(HttpTestingController);
    const stable = async () => {
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();
    };
    await stable();
    if (copies === 'error') {
      http.match(POKEMON_LIST_URL).forEach((request) => request.flush(daycareSpecies()));
      http
        .match(COPIES_URL)
        .filter((request) => !request.cancelled)
        .forEach((request) => request.error(new ProgressEvent('error')));
    } else {
      flushLists(http, copies);
    }
    http.match(CAPTURES_URL).forEach((request) => request.flush({ captures: [] }));
    const click = async (selector: string) => {
      element.querySelector<HTMLButtonElement>(selector)!.click();
      await stable();
    };
    await vi.waitFor(async () => {
      await stable();
      expect(element.querySelector('[data-copy], [data-failed]')).not.toBeNull();
    });
    const reasons = () =>
      Object.fromEntries(
        [...element.querySelectorAll('[data-copy][disabled]')].map((button) => [
          button.getAttribute('data-copy'),
          button.querySelector('small')!.textContent!.trim(),
        ]),
      );
    const hint = () => element.querySelector('[data-hint]')!.textContent!.trim();
    return { fixture, element, http, chosen, closed, click, reasons, hint, stable };
  }

  it('first puts out only those that never breed or are busy', async () => {
    const { element, reasons, hint } = await setup();

    expect(hint()).toBe('Choose the first one. Only those that never breed are off.');
    expect(reasons()).toEqual({
      7: 'Legendaries do not breed',
      8: 'It is a baby',
      10: 'In the team',
      11: 'On the farm',
      12: 'At the Daycare',
      13: 'Reserved',
      14: 'Cannot breed',
    });
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('then tells why each of the others cannot', async () => {
    const { element, click, reasons, hint } = await setup();

    await click('[data-copy="1"]');

    expect(hint()).toBe('These can breed with Charizard. The others say why not.');
    expect(element.querySelector('[data-copy="1"]')).toBeNull();
    expect(reasons()).toMatchObject({ 4: 'Same sex', 6: 'Only with Ditto' });
    expect(element.querySelector('[data-confirm]')!.hasAttribute('disabled')).toBe(true);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('tells another egg group', async () => {
    const { click, reasons } = await setup([GYARADOS, boxed(5, 25, { gender: 'female' })]);

    await click('[data-copy="2"]');

    expect(reasons()).toEqual({ 5: 'Other egg group' });
  });

  it('puts out a second Ditto', async () => {
    const { click, reasons } = await setup([DITTO, boxed(9, 132)]);

    await click('[data-copy="3"]');

    expect(reasons()).toEqual({ 9: 'Two Ditto do not breed' });
  });

  it('says what will hatch and leaves the two', async () => {
    const { element, click, chosen, hint } = await setup();

    await click('[data-copy="1"]');
    await click('[data-copy="2"]');

    expect(hint()).toBe('A level 1 Charmander will hatch.');
    expect(element.querySelector('[data-copy="2"]')!.classList).toContain('pg-sel');
    expect(snapshotHtml(element)).toMatchSnapshot();
    await click('[data-confirm]');
    expect(chosen).toHaveBeenCalledWith([1, 2]);
  });

  it('takes a choice back', async () => {
    const { element, click, hint } = await setup();

    await click('[data-copy="1"]');
    await click('[data-copy="2"]');
    await click('[data-copy="2"]');
    expect(element.querySelector('[data-second-empty]')).not.toBeNull();
    await click('[data-copy="2"]');
    await click('[data-second]');
    expect(element.querySelector('[data-second-empty]')).not.toBeNull();
    await click('[data-first]');
    expect(element.querySelector('[data-first-empty]')).not.toBeNull();
    expect(hint()).toContain('Choose the first one');
  });

  it('names the two species that may hatch', async () => {
    const { click, hint } = await setup([boxed(1, 29, { gender: 'female' }), boxed(2, 132)]);

    await click('[data-copy="1"]');
    await click('[data-copy="2"]');

    expect(hint()).toBe('A level 1 Nidoran♀ or Nidoran♂ will hatch.');
  });

  it('offers to try again when the Box does not arrive', async () => {
    const { element, click, http, stable } = await setup('error');
    expect(snapshotHtml(element)).toMatchSnapshot();

    await click('[data-failed] button');
    flushLists(http, [DITTO]);
    await stable();

    await vi.waitFor(async () => {
      await stable();
      expect(element.querySelector('[data-copy="3"]')).not.toBeNull();
    });
  });

  it('closes', async () => {
    const { element, click, closed } = await setup();

    await click('footer .pg-lt');
    element.querySelector('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }));

    expect(closed).toHaveBeenCalledTimes(2);
  });
});
