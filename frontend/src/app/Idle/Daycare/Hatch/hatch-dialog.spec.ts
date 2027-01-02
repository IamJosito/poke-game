import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { BoxPosition } from '../../../Box/box-position';
import { Hatch } from '../../../models/daycare.model';
import { CAPTURES_URL } from '../../../services/capture.service';
import { DAYCARE_URL } from '../../../services/daycare.service';
import { LanguageService } from '../../../services/language.service';
import { SoundService } from '../../../sound/sound.service';
import { copyOf } from '../../../testing/captures';
import { daycareOf, pairOf } from '../../../testing/daycare';
import { flushLists } from '../../../testing/daycare-setup';
import { snapshotHtml } from '../../../testing/html';
import { settle } from '../../../testing/inventory';
import { storeSession } from '../../../testing/session';
import { HatchDialogComponent } from './hatch-dialog';

const HATCH_URL = `${DAYCARE_URL}/pairs/10/hatch`;
const MYSTERY_URL = `${DAYCARE_URL}/mystery-egg/hatch`;

function hatchOf(changes: Partial<Hatch> = {}, shiny = false): Hatch {
  return {
    copy: copyOf({
      id: 9,
      pokemonId: 4,
      level: 1,
      shiny,
      box: 3,
      nature: 'jolly',
      ability: 'blaze',
    }),
    newSpecies: true,
    natureFrom: 2,
    abilityFrom: 1,
    eggMoves: [{ move: 'dragon-dance', copyId: 2 }],
    daycare: daycareOf(),
    ...changes,
  };
}

describe('HatchDialogComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  async function setup(mystery = false) {
    storeSession();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    TestBed.inject(LanguageService).use('en');
    const play = vi.spyOn(TestBed.inject(SoundService), 'play').mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(HatchDialogComponent);
    fixture.componentRef.setInput('pair', mystery ? null : pairOf('ready'));
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    const element = fixture.nativeElement as HTMLElement;
    const http = TestBed.inject(HttpTestingController);
    const stable = async () => {
      fixture.detectChanges();
      await settle();
      flushLists(http);
      http.match(CAPTURES_URL).forEach((request) => request.flush({ captures: [] }));
      await settle();
      fixture.detectChanges();
    };
    await stable();
    const click = async (selector: string) => {
      element.querySelector<HTMLButtonElement>(selector)!.click();
      await stable();
    };
    const open = async (answer: (url: string) => void) => {
      await click('[data-confirm]');
      answer(mystery ? MYSTERY_URL : HATCH_URL);
      await settle();
      // A refusal asks for the daycare again
      http.match(DAYCARE_URL).forEach((request) => request.flush(daycareOf()));
      await stable();
    };
    const born = async (hatch: Hatch) => {
      await open((url) => http.expectOne(url).flush(hatch));
      await vi.waitFor(async () => {
        await stable();
        expect(element.querySelectorAll('[data-trait]').length).toBeGreaterThan(0);
      });
    };
    return { fixture, element, http, play, closed, click, open, born, stable };
  }

  it('waits to be opened', async () => {
    const { element } = await setup();

    expect(element.textContent).toContain('The egg is moving!');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('presents the hatchling, with what it got from whom', async () => {
    const { element, born, play } = await setup();

    await born(hatchOf());

    expect(element.textContent).toContain('Charmander hatched!');
    expect(
      [...element.querySelectorAll('[data-trait]')].map((trait) =>
        [...trait.children].map((part) => part.textContent!.replace(/\s+/g, ' ').trim()),
      ),
    ).toEqual([
      ['Nature', 'Jolly from Gyarados'],
      ['Ability', 'Blaze from Charizard'],
      ['Egg move', 'Dragon Dance from Gyarados'],
    ]);
    expect(play).toHaveBeenLastCalledWith('jRaro');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('presents a shiny one', async () => {
    const { element, born, play } = await setup();

    await born(hatchOf({ newSpecies: false, abilityFrom: null, eggMoves: [] }, true));

    expect(element.querySelector('[data-shiny]')).not.toBeNull();
    expect(element.querySelector('[data-new]')).toBeNull();
    expect(element.querySelectorAll('[data-trait]')).toHaveLength(2);
    expect(play).toHaveBeenLastCalledWith('shiny');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('keeps the egg ready when the Boxes are full', async () => {
    const { element, http, open } = await setup();

    await open((url) =>
      http.expectOne(url).flush({ code: 'BOXES_FULL' }, { status: 409, statusText: 'Conflict' }),
    );

    expect(element.querySelector('[data-problem="full"]')).not.toBeNull();
    expect(element.querySelector('[data-confirm]')!.hasAttribute('disabled')).toBe(false);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('can be tried again after a network error', async () => {
    const { element, http, open, born } = await setup();

    await open((url) => http.expectOne(url).error(new ProgressEvent('error')));
    expect(element.querySelector('[data-problem="failed"]')).not.toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();

    await born(hatchOf());
    expect(element.querySelector('[data-problem]')).toBeNull();
  });

  it('goes to the box of the hatchling', async () => {
    const { born, click, closed } = await setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    await born(hatchOf());

    await click('[data-see-in-box]');

    expect(TestBed.inject(BoxPosition).box).toBe(3);
    expect(navigate).toHaveBeenCalledWith('/box');
    expect(closed).toHaveBeenCalled();
  });

  it('cannot be closed while it opens', async () => {
    const { element, http, click, closed, stable } = await setup();

    await click('[data-confirm]');
    await click('[data-close-x]');
    expect(closed).not.toHaveBeenCalled();
    http.expectOne(HATCH_URL).flush(hatchOf());
    await stable();

    await click('[data-done]');
    expect(element.querySelector('[data-born]')).not.toBeNull();
    expect(closed).toHaveBeenCalled();
  });

  it('presents what the mystery egg had, from no parent', async () => {
    const { element, born } = await setup(true);

    await born(hatchOf({ natureFrom: null, abilityFrom: null, eggMoves: [] }));

    expect(element.querySelectorAll('[data-trait]')).toHaveLength(2);
    expect(element.textContent).not.toContain('from ');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('presents twins side by side', async () => {
    const { element, born, play } = await setup();
    const twin = hatchOf({}, true);
    twin.copy = { ...twin.copy, id: 11, nature: 'adamant' };

    await born(hatchOf({ newSpecies: false, twin }));

    expect(element.querySelector('h2')!.textContent!.trim()).toBe('New hatchlings');
    expect(element.textContent).toContain('Twins have hatched!');
    expect(element.querySelectorAll('[data-twin]')).toHaveLength(2);
    expect(element.querySelectorAll('[data-shiny]')).toHaveLength(1);
    expect(element.querySelector('[data-new]')).not.toBeNull();
    expect(play).toHaveBeenLastCalledWith('shiny');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('keeps an egg of twins ready without room for the two', async () => {
    const { element, http, open } = await setup();

    await open((url) =>
      http
        .expectOne(url)
        .flush({ code: 'NO_ROOM_FOR_TWINS' }, { status: 409, statusText: 'Conflict' }),
    );

    expect(element.querySelector('[data-problem="twins"]')!.textContent).toContain('room for two');
    expect(element.querySelector('[data-problem] a')).not.toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });
});
