import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { REDUCED_MOTION } from '../Minigames/CircleCatch/capture-animator';
import { PokemonCopy } from '../models/capture.model';
import { CAPTURES_URL, COPIES_URL } from '../services/capture.service';
import { FIRST_GENERATION_URL } from '../services/pokemon.service';
import { CaptureStore } from '../store/capture.store';
import { SoundService } from '../sound/sound.service';
import { snapshotHtml } from '../testing/html';
import { pokemonListResponse } from '../testing/pokemon';
import { flushPokemonDetail } from '../testing/pokemon-detail';
import { storeSession } from '../testing/session';
import { ARROW_HOVER_MS, BoxComponent } from './box.component';

describe('BoxComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    vi.useRealTimers();
    // Missing in the test DOM, so the tests that drag put it there
    Reflect.deleteProperty(document, 'elementFromPoint');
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
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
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
    const slot = (index: number) =>
      element.querySelectorAll<HTMLElement>('[data-testid="slots"] > li')[index];
    const filled = () =>
      [...element.querySelectorAll('[data-testid="slots"] > li')].flatMap((item, index) =>
        item.querySelector('button') ? [index] : [],
      );
    const dialog = () => element.querySelector('dialog')!;
    const press = async (key: string, init: KeyboardEventInit = {}) => {
      dialog().dispatchEvent(
        new KeyboardEvent('keydown', { key, cancelable: true, bubbles: true, ...init }),
      );
      await fixture.whenStable();
    };
    /** Clicks the slot, which opens the menu of its copy */
    const choose = async (index: number) => {
      slot(index).querySelector('button')!.click();
      await fixture.whenStable();
    };

    return {
      fixture,
      element,
      http,
      closed,
      load,
      button,
      click,
      boxName,
      slot,
      filled,
      dialog,
      press,
      choose,
    };
  }

  type Context = ReturnType<typeof setup>;

  it('shows the pokemon in their slot of the first box', async () => {
    const { element, load, boxName, filled } = setup();
    expect(element.querySelector('[role="status"]')).not.toBeNull();

    await load();

    expect(boxName()).toBe('Box 1');
    expect(element.querySelectorAll('[data-testid="slots"] > li')).toHaveLength(30);
    expect(filled()).toEqual([0, 1, 7]);
    expect(element.querySelector('[data-testid="copy-count"]')?.textContent).toContain('4');
    expect(
      element.querySelector('button[aria-label^="Bulbasaur"]')?.getAttribute('aria-label'),
    ).toBe('Bulbasaur, No. 001, slot 1');
    // The sprite of the loading screen, as it is
    const sprite = element.querySelector('[data-testid="slots"] img')!;
    expect(sprite.getAttribute('src')).toContain('/icons/animated/1.png');
    expect(sprite.className).not.toContain('scale-x');
    expect(element.querySelector('[data-testid="preview-empty"]')?.textContent).toContain(
      'Pick a Pokémon',
    );
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('shows the pokemon under the pointer in the left panel', async () => {
    const { fixture, element, load, slot, choose } = setup();
    await load();
    const name = () => element.querySelector('[data-testid="preview-name"]')?.textContent?.trim();

    slot(1).querySelector('button')!.dispatchEvent(new MouseEvent('pointerenter'));
    await fixture.whenStable();
    expect(name()).toBe('Ivysaur');
    expect(element.querySelector('[data-testid="preview-sprite"]')?.className).not.toContain(
      'scale-x',
    );
    expect(snapshotHtml(element)).toMatchSnapshot();

    slot(1).querySelector('button')!.dispatchEvent(new MouseEvent('pointerleave'));
    await fixture.whenStable();
    expect(name()).toBeUndefined();

    // The last one chosen stays on the panel, with the menu closed
    await choose(7);
    slot(7).querySelector('button')!.dispatchEvent(new MouseEvent('pointerleave'));
    await choose(7);
    expect(element.querySelector('[data-menu]')).toBeNull();
    expect(name()).toBe('Bulbasaur');
    expect(element.querySelector('[data-testid="preview"]')?.textContent).toContain(
      'Box 1, slot 8',
    );
  });

  it('goes round the boxes with the arrows and the keyboard', async () => {
    const { element, load, click, button, boxName, press } = setup();
    const play = vi.spyOn(TestBed.inject(SoundService), 'play');
    await load();
    expect((button('Previous box') as HTMLButtonElement).disabled).toBe(false);

    // From the first box to the last one, and from the last one to the first
    await click('Previous box');
    expect(boxName()).toBe('Box 2');
    expect(snapshotHtml(element)).toMatchSnapshot();
    await click('Next box');
    expect(boxName()).toBe('Box 1');
    await click('Next box');
    expect(boxName()).toBe('Box 2');

    await press('ArrowRight');
    expect(boxName()).toBe('Box 1');
    await press('ArrowLeft');
    expect(boxName()).toBe('Box 2');
    await press('a');
    expect(boxName()).toBe('Box 1');
    await press('D');
    expect(boxName()).toBe('Box 2');
    await press('A');
    expect(boxName()).toBe('Box 1');
    await press('d');
    expect(boxName()).toBe('Box 2');
    await press('Enter');
    await press('d', { ctrlKey: true });
    expect(boxName()).toBe('Box 2');
    expect(play.mock.calls.flat()).toEqual(Array(9).fill('cursor'));
  });

  it('has nowhere else to go with a single box', async () => {
    const { load, button, boxName, press } = setup();
    await load([copy(1, 1, 1, 0)]);

    expect((button('Previous box') as HTMLButtonElement).disabled).toBe(true);
    expect((button('Next box') as HTMLButtonElement).disabled).toBe(true);
    await press('ArrowRight');
    expect(boxName()).toBe('Box 1');
  });

  it('opens a menu on a click and closes it on a second click, outside or with Escape', async () => {
    const { fixture, element, load, slot, choose, dialog, press } = setup();
    await load();
    const menu = () => element.querySelector('[data-menu]');

    await choose(1);
    expect(menu()?.getAttribute('aria-label')).toBe('Actions for Ivysaur');
    expect([...menu()!.querySelectorAll('button')].map((b) => b.textContent?.trim())).toEqual([
      'Data',
      'Release',
    ]);
    expect(snapshotHtml(element)).toMatchSnapshot();

    await choose(1);
    expect(menu()).toBeNull();

    await choose(0);
    expect(slot(0).querySelector('[data-menu]')).not.toBeNull();
    // Another copy takes the menu
    await choose(7);
    expect(slot(0).querySelector('[data-menu]')).toBeNull();
    expect(slot(7).querySelector('[data-menu]')).not.toBeNull();

    element.querySelector('article')!.click();
    await fixture.whenStable();
    expect(menu()).toBeNull();

    await choose(0);
    dialog().dispatchEvent(new Event('cancel', { cancelable: true }));
    await fixture.whenStable();
    expect(menu()).toBeNull();
    await choose(0);
    await press('ArrowRight');
    expect(menu()).toBeNull();
  });

  it('closes with the button, the backdrop and Escape', async () => {
    const { fixture, element, closed, load, click, dialog } = setup();
    await load();

    await click('Close');
    expect(closed).toHaveBeenCalledTimes(1);

    dialog().click();
    expect(closed).toHaveBeenCalledTimes(2);

    const escape = new Event('cancel', { cancelable: true });
    dialog().dispatchEvent(escape);
    await fixture.whenStable();
    expect(closed).toHaveBeenCalledTimes(3);
    expect(escape.defaultPrevented).toBe(true);
    // A click inside the box is not a click on the backdrop
    element.querySelector('article')!.click();
    expect(closed).toHaveBeenCalledTimes(3);
  });

  it('opens the data of a copy from the menu and closes it again', async () => {
    const context = setup();
    const { fixture, element, http, load, button, choose, press, boxName } = context;
    await load();
    const play = vi.spyOn(TestBed.inject(SoundService), 'play');

    await choose(1);
    // The page is not stable until the details are answered
    button('Data')!.click();
    TestBed.tick();
    flushPokemonDetail(http, 2);
    await fixture.whenStable();
    expect(element.querySelector('[data-menu]')).toBeNull();
    expect(element.querySelector('app-pokemon-detail')).not.toBeNull();
    expect(element.querySelector('app-pokemon-detail')?.textContent).toContain('Ivysaur');

    // The keys of the details are not the keys of the box
    await press('d');
    expect(boxName()).toBe('Box 1');

    element
      .querySelector<HTMLButtonElement>('app-pokemon-detail button[aria-label="Close"]')!
      .click();
    await fixture.whenStable();
    expect(element.querySelector('app-pokemon-detail')).toBeNull();
    expect(
      play.mock.calls
        .map(([effect]) => effect)
        .filter((effect) => ['open', 'close'].includes(effect)),
    ).toEqual(['open', 'open', 'close']);
  });

  /** Releases the copy of the menu, solving the captcha of Bulbasaur; the answer of the API is up to the test */
  async function askAndSolve(context: Context) {
    const { fixture, element } = context;
    await context.click('Release');
    element
      .querySelectorAll<HTMLImageElement>('dialog img[alt="Bulbasaur"]')
      .forEach((image) => image.closest('button')!.click());
    await fixture.whenStable();
    context.button('Release Bulbasaur')!.click();
    TestBed.tick();
  }

  it('releases only that copy after the captcha', async () => {
    const context = setup();
    const { fixture, element, http, load, click, choose, press, boxName, filled } = context;
    await load();
    const play = vi.spyOn(TestBed.inject(SoundService), 'play');

    await choose(7);
    await click('Release');
    expect(element.querySelector('[data-menu]')).toBeNull();
    expect(element.querySelector('app-release-captcha')).not.toBeNull();
    await press('d');
    expect(boxName()).toBe('Box 1');
    await click('Cancel');
    expect(element.querySelector('app-release-captcha')).toBeNull();
    expect(filled()).toEqual([0, 1, 7]);

    await choose(7);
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
    const { element, http, load, choose } = context;
    await load();

    await choose(0);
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
    expect(boxName()).toBe('Box 2');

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

  describe('sorting', () => {
    const sorted = [copy(1, 1, 1, 0), copy(3, 1, 1, 1), copy(2, 2, 1, 2), copy(4, 1, 2, 0)];
    const sortRequest = (http: HttpTestingController) =>
      vi.waitFor(() => http.expectOne(`${COPIES_URL}/sort`));

    it('sorts the box on screen without a warning, with a spinner inside the box meanwhile', async () => {
      const { fixture, element, http, load, click, boxName } = setup();
      await load();
      const saving = () => element.querySelector('[data-testid="saving"]')!;
      expect(saving().textContent?.trim()).toBe('');

      await click('Next box');
      await click('Sort box');
      expect(element.querySelector('app-confirm-dialog')).toBeNull();
      expect(saving().textContent).toContain('Saving...');
      expect(saving().querySelector('[aria-hidden]')?.className).toContain('animate-spin');
      const request = await sortRequest(http);
      expect(request.request.body).toEqual({ box: 2 });
      expect(snapshotHtml(element)).toMatchSnapshot();

      request.flush({ copies: sorted, boxSize: 30 });
      await vi.waitFor(() => expect(saving().textContent?.trim()).toBe(''));
      await fixture.whenStable();
      expect(boxName()).toBe('Box 2');
    });

    it('warns before sorting every box, and does nothing when the trainer cancels', async () => {
      const { fixture, element, http, load, click, press, boxName } = setup();
      await load();

      await click('Sort all');
      expect(element.querySelector('app-confirm-dialog')?.textContent).toContain('Sort every box?');
      expect(snapshotHtml(element)).toMatchSnapshot();
      // The keys of the warning are not the keys of the box
      await press('d');
      expect(boxName()).toBe('Box 1');

      element.querySelector<HTMLButtonElement>('app-confirm-dialog button')!.click();
      await fixture.whenStable();
      expect(element.querySelector('app-confirm-dialog')).toBeNull();
      http.expectNone(`${COPIES_URL}/sort`);

      await click('Sort all');
      const buttons = element.querySelectorAll<HTMLButtonElement>('app-confirm-dialog button');
      buttons[1].click();
      await fixture.whenStable();
      const request = await sortRequest(http);
      expect(request.request.body).toEqual({});
      expect(element.querySelector('app-confirm-dialog')).toBeNull();
      request.flush({ copies: sorted, boxSize: 30 });
      await fixture.whenStable();
    });

    it('shows the spinner while a move is saved and an error when sorting fails', async () => {
      const { fixture, element, http, load, click } = setup();
      await load();

      await click('Sort box');
      (await sortRequest(http)).flush('boom', { status: 500, statusText: 'Error' });
      await vi.waitFor(() => {
        TestBed.tick();
        http.expectOne(COPIES_URL).flush({ copies: COPIES, boxSize: 30 });
      });
      await fixture.whenStable();

      expect(element.querySelector('[role="alert"]')?.textContent).toContain('could not be sorted');
      expect(element.querySelector('[data-testid="saving"]')?.textContent?.trim()).toBe('');
    });

    it('has nothing to sort in an empty box', async () => {
      const { element, load, button } = setup();
      await load([]);

      expect((button('Sort box') as HTMLButtonElement).disabled).toBe(true);
      expect((button('Sort all') as HTMLButtonElement).disabled).toBe(true);
      expect(element.querySelector('app-confirm-dialog')).toBeNull();
    });
  });

  describe('dragging', () => {
    const fire = (type: string, target: EventTarget, x: number, y: number) =>
      target.dispatchEvent(
        new MouseEvent(type, {
          bubbles: true,
          cancelable: true,
          clientX: x,
          clientY: y,
          button: 0,
        }),
      );

    /** What the browser finds under the pointer */
    const under = (element: Element | null) =>
      Object.defineProperty(document, 'elementFromPoint', {
        value: () => element,
        configurable: true,
      });

    /** Moves the copy of a slot over another one and lets it go there */
    async function drag(context: Context, from: number, to: Element | null, drop = true) {
      const source = context.slot(from).querySelector('button')!;
      fire('pointerdown', source, 10, 10);
      under(to);
      fire('pointermove', document, 40, 40);
      await context.fixture.whenStable();
      if (drop) {
        fire('pointerup', document, 40, 40);
        await context.fixture.whenStable();
        // A real click carries the number of presses, unlike the keyboard
        source.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
        await context.fixture.whenStable();
      }
    }

    const sent = (http: HttpTestingController, copyId: number) =>
      vi.waitFor(() => http.expectOne(`${COPIES_URL}/${copyId}/position`));

    it('moves a copy to a free slot and keeps the answer of the API', async () => {
      const context = setup();
      const { fixture, element, http, load, slot, filled } = context;
      await load();

      await drag(context, 0, slot(5), false);
      expect(
        element.querySelector<HTMLElement>('[data-testid="drag-ghost"]')?.getAttribute('style'),
      ).toBe('left: 40px; top: 40px;');
      expect(slot(5).className).toContain('bg-white/40');
      expect(element.querySelector('[data-testid="preview-name"]')?.textContent).toContain(
        'Bulbasaur',
      );
      expect(snapshotHtml(element)).toMatchSnapshot();

      fire('pointerup', document, 40, 40);
      await fixture.whenStable();
      expect(element.querySelector('[data-testid="drag-ghost"]')).toBeNull();
      expect(filled()).toEqual([1, 5, 7]);

      const request = await sent(http, 1);
      expect(request.request.method).toBe('PUT');
      expect(request.request.body).toEqual({ box: 1, slot: 5 });
      request.flush({
        copies: [copy(2, 2, 1, 1), copy(1, 1, 1, 5), copy(3, 1, 1, 7), COPIES[3]],
        boxSize: 30,
      });
      await fixture.whenStable();

      expect(filled()).toEqual([1, 5, 7]);
      expect(element.querySelector('[data-menu]')).toBeNull();
    });

    it('swaps two copies and does not open the menu after the drag', async () => {
      const context = setup();
      const { fixture, element, http, load, slot, filled } = context;
      await load();

      await drag(context, 0, slot(1));
      const request = await sent(http, 1);
      expect(request.request.body).toEqual({ box: 1, slot: 1 });
      expect(filled()).toEqual([0, 1, 7]);
      expect(
        element.querySelector('[data-testid="slots"] > li:nth-child(2) img')?.getAttribute('src'),
      ).toContain('/animated/1.png');
      expect(element.querySelector('[data-menu]')).toBeNull();
      request.flush({ copies: COPIES, boxSize: 30 });
      await fixture.whenStable();
    });

    it('shows the old place again with an error when the move fails', async () => {
      const context = setup();
      const { fixture, element, http, load, slot, filled } = context;
      await load();

      await drag(context, 0, slot(5));
      (await sent(http, 1)).flush('boom', { status: 500, statusText: 'Error' });
      await vi.waitFor(() => {
        TestBed.tick();
        http.expectOne(COPIES_URL).flush({ copies: COPIES, boxSize: 30 });
      });
      await fixture.whenStable();

      expect(filled()).toEqual([0, 1, 7]);
      expect(element.querySelector('[role="alert"]')?.textContent).toContain('could not be moved');
    });

    it('does nothing when the copy is dropped outside the slots', async () => {
      const context = setup();
      const { fixture, element, http, load, filled } = context;
      await load();

      await drag(context, 0, element.querySelector('article'));
      await fixture.whenStable();

      expect(filled()).toEqual([0, 1, 7]);
      http.expectNone(`${COPIES_URL}/1/position`);
    });

    it('keeps a press that barely moves as a click, which opens the menu', async () => {
      const context = setup();
      const { element, http, load, slot, fixture } = context;
      await load();
      const source = slot(0).querySelector('button')!;

      fire('pointerdown', source, 10, 10);
      fire('pointermove', document, 12, 12);
      fire('pointerup', document, 12, 12);
      source.click();
      await fixture.whenStable();

      expect(element.querySelector('[data-menu]')).not.toBeNull();
      expect(element.querySelector('[data-testid="drag-ghost"]')).toBeNull();
      http.expectNone(`${COPIES_URL}/1/position`);
    });

    it('drops nothing when the browser cancels the drag, or with another button', async () => {
      const context = setup();
      const { element, http, load, slot, fixture } = context;
      await load();
      const source = slot(0).querySelector('button')!;

      await drag(context, 0, slot(5), false);
      fire('pointercancel', document, 40, 40);
      await fixture.whenStable();
      expect(element.querySelector('[data-testid="drag-ghost"]')).toBeNull();

      source.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 2 }));
      fire('pointermove', document, 80, 80);
      await fixture.whenStable();
      expect(element.querySelector('[data-testid="drag-ghost"]')).toBeNull();
      http.expectNone(`${COPIES_URL}/1/position`);
    });

    it('carries a copy to another box by holding it over an arrow', async () => {
      const context = setup();
      const { fixture, element, http, load, slot, boxName, button } = context;
      await load();
      vi.useFakeTimers();

      const source = slot(0).querySelector('button')!;
      fire('pointerdown', source, 10, 10);
      under(button('Next box')!);
      fire('pointermove', document, 40, 40);
      expect(boxName()).toBe('Box 1');
      // Still over the arrow: the next box comes up after the delay, and the one after it
      vi.advanceTimersByTime(ARROW_HOVER_MS);
      TestBed.tick();
      expect(boxName()).toBe('Box 2');
      fire('pointermove', document, 41, 41);
      vi.advanceTimersByTime(ARROW_HOVER_MS);
      TestBed.tick();
      expect(boxName()).toBe('Box 1');
      vi.advanceTimersByTime(ARROW_HOVER_MS);
      TestBed.tick();
      expect(boxName()).toBe('Box 2');

      // Leaving the arrow stops it
      under(slot(3));
      fire('pointermove', document, 60, 60);
      vi.advanceTimersByTime(ARROW_HOVER_MS * 3);
      TestBed.tick();
      expect(boxName()).toBe('Box 2');
      fire('pointerup', document, 60, 60);
      vi.useRealTimers();
      await fixture.whenStable();

      expect(
        [...element.querySelectorAll('[data-testid="slots"] > li')].flatMap((item, index) =>
          item.querySelector('button') ? [index] : [],
        ),
      ).toEqual([0, 3]);
      const request = await sent(http, 1);
      expect(request.request.body).toEqual({ box: 2, slot: 3 });
      request.flush({
        copies: [COPIES[1], COPIES[2], copy(4, 1, 2, 0), copy(1, 1, 2, 3)],
        boxSize: 30,
      });
      await fixture.whenStable();
    });

    it('stops listening to the pointer when the box closes', async () => {
      const context = setup();
      const { fixture, load, slot } = context;
      await load();

      fire('pointerdown', slot(0).querySelector('button')!, 10, 10);
      const remove = vi.spyOn(document, 'removeEventListener');
      fixture.destroy();

      expect(remove.mock.calls.map(([type]) => type)).toEqual([
        'pointermove',
        'pointerup',
        'pointercancel',
      ]);
    });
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
