import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { REDUCED_MOTION } from '../Minigames/CircleCatch/capture-animator';
import { PokemonCopy } from '../models/capture.model';
import { AUTH_URL } from '../services/auth.service';
import { CAPTURES_URL, COPIES_URL } from '../services/capture.service';
import { FIRST_GENERATION_URL } from '../services/pokemon.service';
import { CaptureStore } from '../store/capture.store';
import { SoundService } from '../sound/sound.service';
import { snapshotHtml } from '../testing/html';
import { pokemonListResponse } from '../testing/pokemon';
import { flushPokemonDetail } from '../testing/pokemon-detail';
import { storeSession } from '../testing/session';
import { BoxComponent } from './box.component';

describe('BoxComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  const copy = (id: number, pokemonId: number, box: number, slot: number): PokemonCopy => ({
    id,
    pokemonId,
    capturedAt: '2026-01-02T03:04:05Z',
    box,
    slot,
  });

  /** Two Bulbasaur and an Ivysaur in the first box, and one more Bulbasaur in the second */
  const COPIES = [copy(1, 1, 1, 0), copy(2, 2, 1, 1), copy(3, 1, 1, 7), copy(4, 1, 2, 0)];

  function setup(options: { reducedMotion?: boolean } = {}) {
    storeSession();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: REDUCED_MOTION, useValue: () => options.reducedMotion ?? false },
      ],
    });
    const fixture = TestBed.createComponent(BoxComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(`${AUTH_URL}/me`).flush({ id: 1, username: 'ash' });
    const element = fixture.nativeElement as HTMLElement;

    const load = async (copies: PokemonCopy[] = COPIES) => {
      http.expectOne(CAPTURES_URL).flush({ captures: [] });
      http.expectOne(COPIES_URL).flush({ copies, boxSize: 30 });
      http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse('bulbasaur', 'ivysaur'));
      await fixture.whenStable();
    };
    const button = (label: string) =>
      [...element.querySelectorAll('button')].find(
        (b) => b.textContent?.trim() === label || b.getAttribute('aria-label') === label,
      );
    const click = async (label: string) => {
      button(label)!.click();
      await fixture.whenStable();
    };
    const boxName = () => element.querySelector('[data-testid="box-name"]')?.textContent?.trim();
    const filled = () =>
      [...element.querySelectorAll('[data-testid="slots"] li')].flatMap((item, index) =>
        item.querySelector('button') ? [index] : [],
      );

    return { fixture, element, http, load, button, click, boxName, filled };
  }

  it('shows the pokemon in their slot of the first box', async () => {
    const { element, load, boxName, filled } = setup();
    expect(element.querySelector('[role="status"]')).not.toBeNull();

    await load();

    expect(boxName()).toBe('Box 1');
    expect(element.querySelectorAll('[data-testid="slots"] li')).toHaveLength(30);
    expect(filled()).toEqual([0, 1, 7]);
    expect(element.querySelector('[data-testid="copy-count"]')?.textContent).toContain('4');
    expect(
      element.querySelector('button[aria-label^="Bulbasaur"]')?.getAttribute('aria-label'),
    ).toBe('Bulbasaur, No. 001, slot 1');
    expect(element.querySelector('img')?.getAttribute('src')).toContain('/1.png');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('changes box with the arrows and the keyboard, never past the first or the last', async () => {
    const { fixture, element, load, click, button, boxName, filled } = setup();
    const play = vi.spyOn(TestBed.inject(SoundService), 'play');
    await load();
    expect((button('Previous box') as HTMLButtonElement).disabled).toBe(true);

    await click('Next box');
    expect(boxName()).toBe('Box 2');
    expect(filled()).toEqual([0]);
    expect((button('Next box') as HTMLButtonElement).disabled).toBe(true);
    expect(snapshotHtml(element)).toMatchSnapshot();

    const press = async (key: string) => {
      element
        .querySelector('section')!
        .dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true, bubbles: true }));
      await fixture.whenStable();
    };
    await press('ArrowRight');
    expect(boxName()).toBe('Box 2');
    await press('ArrowLeft');
    expect(boxName()).toBe('Box 1');
    await press('Enter');
    expect(boxName()).toBe('Box 1');
    expect(play.mock.calls.flat()).toEqual(['cursor', 'cursor']);
  });

  /** Opens the details of the n-th copy shown; the page is not stable until they are answered */
  async function openCopy(context: ReturnType<typeof setup>, position: number, fetch = true) {
    const { fixture, element, http } = context;
    element.querySelectorAll<HTMLButtonElement>('[data-testid="slots"] button')[position].click();
    TestBed.tick();
    if (fetch) {
      flushPokemonDetail(http, 1);
    }
    await fixture.whenStable();
  }

  /** Releases the open copy, solving the captcha of Bulbasaur; the answer of the API is up to the test */
  async function askAndSolve(context: ReturnType<typeof setup>) {
    const { fixture, element } = context;
    await context.click('Release this copy');
    element
      .querySelectorAll<HTMLImageElement>('dialog img[alt="Bulbasaur"]')
      .forEach((image) => image.closest('button')!.click());
    await fixture.whenStable();
    context.button('Release Bulbasaur')!.click();
    TestBed.tick();
  }

  it('opens the details of a copy and releases only that copy after the captcha', async () => {
    const context = setup();
    const { fixture, element, http, load, click, filled } = context;
    await load();
    const play = vi.spyOn(TestBed.inject(SoundService), 'play');

    await openCopy(context, 2);
    expect(element.querySelector('dialog')).not.toBeNull();
    expect(element.querySelector('[data-testid="captured-at"]')?.textContent).toContain('2026');
    expect(snapshotHtml(element)).toMatchSnapshot();

    await click('Release this copy');
    expect(element.querySelector('app-pokemon-detail')).toBeNull();
    await click('Cancel');
    expect(element.querySelector('app-release-captcha')).toBeNull();
    expect(filled()).toEqual([0, 1, 7]);

    await openCopy(context, 2, false);
    await askAndSolve(context);
    const request = http.expectOne(`${COPIES_URL}/3`);
    expect(request.request.method).toBe('DELETE');
    request.flush({ pokemonId: 1, quantity: 2 });
    await vi.waitFor(() => {
      TestBed.tick();
      http.expectOne(COPIES_URL).flush({ copies: [COPIES[0], COPIES[1], COPIES[3]], boxSize: 30 });
    });
    await fixture.whenStable();

    expect(filled()).toEqual([0, 1]);
    // The other sounds come from every click on a button
    expect(
      play.mock.calls
        .map(([effect]) => effect)
        .filter((effect) => ['open', 'close', 'release'].includes(effect)),
    ).toEqual(['open', 'open', 'release']);
  });

  it('shows an error when a copy cannot be released', async () => {
    const context = setup();
    const { fixture, element, http, load } = context;
    await load();

    await openCopy(context, 0);
    await askAndSolve(context);
    http.expectOne(`${COPIES_URL}/1`).flush('boom', { status: 500, statusText: 'Error' });
    await vi.waitFor(() =>
      expect(element.querySelector('[role="alert"]')?.textContent).toContain('Could not release'),
    );
    expect(element.querySelectorAll('[data-testid="slots"] button')).toHaveLength(3);
  });

  it('goes back to the last box when the one on screen disappears', async () => {
    const { fixture, element, http, load, click, boxName } = setup();
    await load();
    await click('Next box');

    const release = TestBed.inject(CaptureStore).releaseCopy(COPIES[3]);
    http.expectOne(`${COPIES_URL}/4`).flush({ pokemonId: 1, quantity: 2 });
    await release;
    TestBed.tick();
    http.expectOne(COPIES_URL).flush({ copies: COPIES.slice(0, 3), boxSize: 30 });
    await fixture.whenStable();

    expect(boxName()).toBe('Box 1');
    expect(element.querySelector('[data-testid="slots"] button')).not.toBeNull();
  });

  it('invites the trainer to catch a pokemon when the box is empty', async () => {
    const { element, load, boxName, filled } = setup();

    await load([]);

    expect(boxName()).toBe('Box 1');
    expect(filled()).toEqual([]);
    expect(element.querySelector('a[href="/minigames"]')).not.toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('lets the trainer retry when the copies cannot be loaded', async () => {
    const { fixture, element, http, button } = setup();
    http.expectOne(CAPTURES_URL).flush({ captures: [] });
    http.expectOne(COPIES_URL).flush('boom', { status: 500, statusText: 'Error' });
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse('bulbasaur'));
    await fixture.whenStable();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Could not load');
    expect(element.querySelector('[data-testid="slots"]')).toBeNull();

    button('Retry')!.click();
    TestBed.tick();
    http.expectOne(COPIES_URL).flush({ copies: [copy(1, 1, 1, 0)], boxSize: 30 });
    await fixture.whenStable();

    expect(element.querySelector('[role="alert"]')).toBeNull();
    expect(element.querySelectorAll('[data-testid="slots"] button')).toHaveLength(1);
  });

  it('lets the trainer retry when the pokemon list cannot be loaded', async () => {
    const { fixture, element, http, button } = setup();
    http.expectOne(CAPTURES_URL).flush({ captures: [] });
    http.expectOne(COPIES_URL).flush({ copies: COPIES, boxSize: 30 });
    http.expectOne(FIRST_GENERATION_URL).flush('boom', { status: 500, statusText: 'Error' });
    await fixture.whenStable();

    expect(element.querySelector('[role="alert"]')).not.toBeNull();
    button('Retry')!.click();
    TestBed.tick();
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse('bulbasaur', 'ivysaur'));
    await fixture.whenStable();

    expect(element.querySelectorAll('[data-testid="slots"] button')).toHaveLength(3);
  });

  it('skips the hover movement when the user prefers reduced motion', async () => {
    const still = setup({ reducedMotion: true });
    await still.load();
    expect(still.element.querySelector('[data-testid="slots"] button')?.className).not.toContain(
      'transition',
    );
  });

  it('moves the slots on hover otherwise', async () => {
    const { element, load } = setup();
    await load();

    expect(element.querySelector('[data-testid="slots"] button')?.className).toContain(
      'transition',
    );
  });

  it('asks for nothing on the server', () => {
    storeSession();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PLATFORM_ID, useValue: 'server' },
      ],
    });
    TestBed.createComponent(BoxComponent);
    TestBed.tick();

    TestBed.inject(HttpTestingController).expectNone(COPIES_URL);
  });
});
