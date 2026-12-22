import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { AUTH_URL } from '../../services/auth.service';
import { CAPTURES_URL, COPIES_URL } from '../../services/capture.service';
import { FIRST_GENERATION_URL } from '../../services/pokemon.service';
import { copyOf } from '../../testing/captures';
import { pokemonListResponse } from '../../testing/pokemon';
import { storeSession } from '../../testing/session';
import { BoxPosition } from '../box-position';
import { PokemonDataPageComponent } from './pokemon-data-page';

describe('PokemonDataPageComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  async function setup(copyId: string, copiesStatus = 200) {
    storeSession();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    TestBed.overrideProvider(ActivatedRoute, {
      useValue: {
        paramMap: of(convertToParamMap({ copyId })),
        snapshot: { queryParamMap: convertToParamMap({}) },
      },
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(PokemonDataPageComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(`${AUTH_URL}/me`).flush({ id: 1, username: 'ash' });
    http.expectOne(CAPTURES_URL).flush({ captures: [] });
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse('bulbasaur'));
    const request = http.expectOne(COPIES_URL);
    if (copiesStatus === 200) {
      const copies = [copyOf({ id: 7, pokemonId: 1, box: 3, slot: 0, teamSlot: null })];
      request.flush({ copies, boxSize: 30, boxes: 40 });
    } else {
      request.flush('boom', { status: copiesStatus, statusText: 'Error' });
    }
    // The lists arrive a turn after their requests are answered
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
    const element = fixture.nativeElement as HTMLElement;
    return { element, navigate, http };
  }

  it('shows the copy, with the way back to its box and to train it', async () => {
    const { element, navigate } = await setup('7');

    expect(element.querySelector('app-pokemon-data')).not.toBeNull();
    expect(element.querySelector('[data-testid="back"]')?.getAttribute('href')).toBe('/box');
    expect(element.querySelector('[data-testid="train"]')?.getAttribute('href')).toBe(
      '/training?copy=7',
    );
    expect(TestBed.inject(BoxPosition).box).toBe(3);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('goes back to the Box for a copy that does not exist', async () => {
    const { navigate } = await setup('99');

    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/box'], { replaceUrl: true });
  });

  it('lets the trainer retry when the copies cannot be loaded', async () => {
    const { element, navigate, http } = await setup('7', 500);

    expect(element.querySelector('[role="alert"]')).not.toBeNull();
    element.querySelector<HTMLButtonElement>('[data-retry]')!.click();
    TestBed.tick();
    http.expectOne(COPIES_URL);
    expect(navigate).not.toHaveBeenCalled();
  });
});
