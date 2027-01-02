import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Camp } from '../../models/camp.model';
import { CAMP_URL } from '../../services/camp.service';
import { CAPTURES_URL, COPIES_URL } from '../../services/capture.service';
import { POKEMON_LIST_URL } from '../../services/pokemon.service';
import { CaptureStore } from '../../store/capture.store';
import { copyOf } from '../../testing/captures';
import { snapshotHtml } from '../../testing/html';
import { settle } from '../../testing/inventory';
import { pokemonListResponse } from '../../testing/pokemon';
import { storeSession } from '../../testing/session';
import { CampDialogComponent } from './camp-dialog';

describe('CampDialogComponent', () => {
  afterEach(() => localStorage.clear());

  const COPIES = [
    copyOf({ id: 1, pokemonId: 1, box: 1, slot: 0, level: 14 }),
    copyOf({ id: 2, pokemonId: 2, box: 2, slot: 0, nickname: 'Ivy' }),
    copyOf({ id: 3, pokemonId: 1, box: 1, slot: 5, working: true }),
    copyOf({ id: 4, pokemonId: 2, box: 1, slot: 2, reserved: true }),
    copyOf({ id: 5, pokemonId: 1, box: null, slot: null, teamSlot: 0 }),
  ];

  async function setup(members: Camp['members'] = []) {
    storeSession();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    TestBed.inject(CaptureStore).loadCopies();
    const fixture = TestBed.createComponent(CampDialogComponent);
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(CAPTURES_URL).flush({ captures: [] });
    http.expectOne(COPIES_URL).flush({ copies: COPIES, boxSize: 30, boxes: 3 });
    http.expectOne(POKEMON_LIST_URL).flush(pokemonListResponse('bulbasaur', 'ivysaur'));
    http.expectOne(CAMP_URL).flush({ slots: 3, members });
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const press = async (selector: string) => {
      element.querySelector<HTMLElement>(selector)!.click();
      await fixture.whenStable();
    };
    const candidates = () =>
      [...element.querySelectorAll('[data-candidate]')].map((button) =>
        button.getAttribute('data-candidate'),
      );
    const answer = async (url: string, camp: Camp) => {
      http.expectOne(url).flush(camp);
      await settle();
      await fixture.whenStable();
    };
    return { fixture, element, http, press, candidates, answer, closed };
  }

  it('says that the camp is empty, and closes', async () => {
    const { element, press, closed } = await setup();

    expect(snapshotHtml(element)).toMatchSnapshot();
    await press('[data-done]');
    expect(closed).toHaveBeenCalledOnce();
  });

  it('chooses one of the Boxes for an empty place, never a reserved one or one of the team', async () => {
    const { element, press, candidates, http, fixture } = await setup([{ place: 1, copyId: 1 }]);

    await press('[data-place="2"] [data-empty]');
    expect(candidates()).toEqual(['3', '2']);
    expect(element.querySelector<HTMLButtonElement>('[data-add]')!.disabled).toBe(true);
    await press('[data-candidate="2"]');
    expect(snapshotHtml(element)).toMatchSnapshot();

    element.querySelector<HTMLElement>('[data-add]')!.click();
    const request = http.expectOne(`${CAMP_URL}/2`);
    expect(request.request.body).toEqual({ copyId: 2 });
    request.flush({
      slots: 3,
      members: [
        { place: 1, copyId: 1 },
        { place: 2, copyId: 2 },
      ],
    });
    await fixture.whenStable();
    expect(element.querySelector('[data-place="2"]')!.textContent).toContain('Ivy');
    expect(candidates()).toEqual([]);
  });

  it('can be cancelled before adding', async () => {
    const { press, candidates } = await setup();

    await press('[data-place="1"] [data-empty]');
    await press('footer button');
    expect(candidates()).toEqual([]);
  });

  it('says that the camp is full, and takes one out', async () => {
    const full = [1, 2, 3].map((place) => ({ place, copyId: place }));
    const { element, press, answer } = await setup(full);

    expect(snapshotHtml(element)).toMatchSnapshot();
    await press('[data-place="2"] [data-remove]');
    await answer(`${CAMP_URL}/2`, { slots: 3, members: [full[0], full[2]] });
    expect(element.querySelector('[data-place="2"] [data-empty]')).not.toBeNull();
  });

  it('reads the camp again when a change is refused', async () => {
    const { element, press, http, answer, fixture } = await setup([{ place: 1, copyId: 1 }]);

    await press('[data-place="1"] [data-remove]');
    http.expectOne(`${CAMP_URL}/1`).flush({}, { status: 409, statusText: 'Conflict' });
    await settle();
    TestBed.tick();
    http.expectOne(COPIES_URL).flush({ copies: COPIES, boxSize: 30, boxes: 3 });
    await answer(CAMP_URL, { slots: 3, members: [] });
    expect(element.querySelector('[role="alert"]')).not.toBeNull();
  });
});
