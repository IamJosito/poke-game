import { ToastService } from '../shared/Toast/toast.service';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { PokemonCopy } from '../models/capture.model';
import { AUTH_URL } from '../services/auth.service';
import { CAPTURES_URL, COPIES_URL } from '../services/capture.service';
import { GUEST_PROGRESS_KEY } from '../services/guest-progress.service';
import { POKEMON_LIST_URL } from '../services/pokemon.service';
import { CAMP_URL } from '../services/camp.service';
import { SAVED_TEAMS_URL } from '../services/saved-team.service';
import { SHINY_SHOP_URL } from '../services/shiny-shop.service';
import { AuthStore } from '../store/auth.store';
import { CaptureStore } from '../store/capture.store';
import { SoundService } from '../sound/sound.service';
import { loadHeldItems } from '../catalog/held-items';
import { copyOf } from '../testing/captures';
import { snapshotHtml } from '../testing/html';
import { pokemonListResponse } from '../testing/pokemon';
import { savedTeams } from '../testing/saved-teams';
import { storeSession } from '../testing/session';
import { shinyShopOf } from '../testing/shiny-shop';
import { ARROW_HOVER_MS, BoxComponent } from './box.component';

describe('BoxComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    vi.useRealTimers();
    // Missing in the test DOM, so the tests that drag put it there
    Reflect.deleteProperty(document, 'elementFromPoint');
  });

  const copy = (id: number, pokemonId: number, box: number, slot: number): PokemonCopy =>
    copyOf({ id, pokemonId, box, slot });

  /** Two Bulbasaur and an Ivysaur in the first box, and one more Bulbasaur in the second */
  const COPIES = [copy(1, 1, 1, 0), copy(2, 2, 1, 1), copy(3, 1, 1, 7), copy(4, 1, 2, 0)];

  function setup(options: {} = {}) {
    storeSession();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(BoxComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    const element = fixture.nativeElement as HTMLElement;

    const load = async (copies: PokemonCopy[] = COPIES, owned: string[] = []) => {
      http.expectOne(SHINY_SHOP_URL).flush(shinyShopOf({ owned }));
      http.expectOne(`${AUTH_URL}/me`).flush({ id: 1, username: 'ash' });
      http.expectOne(CAPTURES_URL).flush({ captures: [] });
      http.expectOne(COPIES_URL).flush({ copies, boxSize: 30, boxes: 40 });
      http.expectOne(POKEMON_LIST_URL).flush(pokemonListResponse('bulbasaur', 'ivysaur'));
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
    const boxName = () =>
      element
        .querySelector('[data-testid="box-name"]')
        ?.textContent?.replace('Box', '')
        .replace(/\s+/g, ' ')
        .trim();
    const slot = (index: number) =>
      element.querySelectorAll<HTMLElement>('[data-testid="slots"] > li')[index];
    const filled = () =>
      [...element.querySelectorAll('[data-testid="slots"] > li')].flatMap((item, index) =>
        item.querySelector('button') ? [index] : [],
      );
    const press = async (key: string, init: KeyboardEventInit = {}) => {
      document.dispatchEvent(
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
      load,
      button,
      click,
      boxName,
      slot,
      filled,
      press,
      choose,
    };
  }

  type Context = ReturnType<typeof setup>;

  it('offers the Camp once the upgrade is owned, and opens it', async () => {
    const { element, load, http, fixture } = setup();
    await load(COPIES, ['camp']);
    expect(snapshotHtml(element.querySelector('[data-testid="camp"]')!)).toMatchSnapshot();
    expect(element.querySelector('[data-testid="camp-phone"]')).not.toBeNull();
    element.querySelector<HTMLButtonElement>('[data-testid="camp"]')!.click();
    await fixture.whenStable();

    http.expectOne(CAMP_URL).flush({ slots: 3, members: [] });
    await fixture.whenStable();
    element.querySelector<HTMLButtonElement>('app-camp-dialog [data-close-x]')!.click();
    await fixture.whenStable();
    expect(element.querySelector('app-camp-dialog')).toBeNull();
  });

  it('offers the saved teams once the upgrade is owned, and opens them', async () => {
    const { element, load, http, fixture } = setup();
    await load(COPIES, ['saved-teams']);
    expect(snapshotHtml(element.querySelector('[data-testid="team"]')!)).toMatchSnapshot();
    element.querySelector<HTMLButtonElement>('[data-testid="saved-teams-phone"]')!.click();
    await fixture.whenStable();

    http.expectOne(SAVED_TEAMS_URL).flush(savedTeams());
    await fixture.whenStable();
    element.querySelector<HTMLButtonElement>('app-saved-teams [data-close-x]')!.click();
    await fixture.whenStable();
    expect(element.querySelector('app-saved-teams')).toBeNull();
  });

  it('locks a copy reserved for a friend: no team, no unlocking and no release', async () => {
    const { element, load, choose, http } = setup();
    await load([{ ...COPIES[0], reserved: true }, ...COPIES.slice(1)]);

    expect(element.querySelectorAll('[data-testid="lock"]')).toHaveLength(1);
    expect(
      element.querySelector(
        'button[aria-label="Bulbasaur, No. 001, slot 1, reserved for a friend"]',
      ),
    ).not.toBeNull();
    await choose(0);
    for (const option of [
      '[data-testid="menu-join-team"]',
      '[data-testid="menu-protect"]',
      '[data-release]',
    ]) {
      const button = element.querySelector<HTMLButtonElement>(option)!;
      expect(button.disabled).toBe(true);
      expect(button.title).toBe('Waiting for a friend’s reply or battling');
    }

    await TestBed.inject(CaptureStore).releaseCopy({ ...COPIES[0], reserved: true });
    http.expectNone(`${COPIES_URL}/1`);
  });

  it('does not release the last Pokémon of an account, from the menu or from the bin', async () => {
    const { element, load, choose, click } = setup();
    await load([copy(1, 1, 1, 0)]);

    await choose(0);
    const release = element.querySelector<HTMLButtonElement>('[data-release]')!;
    expect(release.disabled).toBe(true);
    expect(release.title).toBe('You cannot be left with no Pokémon.');

    await click('Select several');
    element.querySelector<HTMLElement>('[data-trash]')!.click();
    await vi.waitFor(() =>
      expect(element.querySelector('[role="alert"]')?.textContent).toContain(
        'You cannot be left with no Pokémon.',
      ),
    );
    expect(element.querySelector('app-confirm-dialog')).toBeNull();
  });

  it('shows the pokemon in their slot of the first box', async () => {
    const { element, load, boxName, filled } = setup();
    expect(element.querySelector('[role="status"]')).not.toBeNull();

    await load();

    expect(boxName()).toBe('1 / 40');
    expect(element.querySelectorAll('[data-testid="slots"] > li')).toHaveLength(30);
    expect(filled()).toEqual([0, 1, 7]);
    expect(element.querySelector('[data-testid="team-count"]')?.textContent?.trim()).toBe('0 / 6');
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

  it('keeps a Pokémon that works in the farm from being released or selected', async () => {
    const { fixture, element, load, choose, click, slot } = setup();
    await load([{ ...copy(1, 1, 1, 0), working: true }, copy(2, 2, 1, 1)]);

    expect(slot(0).querySelector('[data-testid="working"]')).not.toBeNull();
    expect(slot(0).querySelector('button')!.getAttribute('aria-label')).toBe(
      'Bulbasaur, number 001, slot 1, working in the farm',
    );
    await choose(0);
    expect(element.querySelector('[data-testid="preview-working"]')).not.toBeNull();
    const release = element.querySelector<HTMLButtonElement>('[data-release]')!;
    expect(release.disabled).toBe(true);
    expect(release.title).toBe('Take it out of the farm to release it');

    await click('Select several');
    const count = () =>
      element.querySelector('[data-testid="selected-count"]')?.textContent?.trim();
    const before = count();
    await choose(0);
    expect(count()).toBe(before);
    slot(0)
      .querySelector('button')!
      .dispatchEvent(new MouseEvent('pointerdown', { button: 0, bubbles: true }));
    await fixture.whenStable();
    expect(element.querySelector('[data-testid="drag-ghost"]')).toBeNull();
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
    // The types come with a catalog that is loaded apart
    await vi.waitFor(() =>
      expect(element.querySelectorAll('[data-testid="preview"] app-type-label')).toHaveLength(2),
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
    expect(boxName()).toBe('40 / 40');
    expect(snapshotHtml(element)).toMatchSnapshot();
    await click('Next box');
    expect(boxName()).toBe('1 / 40');
    await click('Next box');
    expect(boxName()).toBe('2 / 40');

    await press('ArrowRight');
    expect(boxName()).toBe('3 / 40');
    await press('ArrowLeft');
    expect(boxName()).toBe('2 / 40');
    await press('a');
    expect(boxName()).toBe('1 / 40');
    await press('D');
    expect(boxName()).toBe('2 / 40');
    await press('A');
    expect(boxName()).toBe('1 / 40');
    await press('d');
    expect(boxName()).toBe('2 / 40');
    await press('Enter');
    await press('d', { ctrlKey: true });
    expect(boxName()).toBe('2 / 40');
    expect(play.mock.calls.flat()).toEqual(Array(9).fill('cursor'));
  });

  it.each([
    ['a field', '<input />', 'input'],
    ['the search of the friends panel', '<dialog open><input /></dialog>', 'input'],
    ['a button of a dialog', '<dialog open><button></button></dialog>', 'button'],
  ])('leaves the keys pressed in %s alone', async (_, html, selector) => {
    const { fixture, load, boxName } = setup();
    await load();
    const outside = document.createElement('div');
    outside.innerHTML = html;
    document.body.append(outside);

    for (const key of ['a', 'A', 'd', 'D', 'ArrowLeft', 'ArrowRight']) {
      const event = new KeyboardEvent('keydown', { key, cancelable: true, bubbles: true });
      outside.querySelector(selector)!.dispatchEvent(event);
      await fixture.whenStable();
      expect(event.defaultPrevented).toBe(false);
      expect(boxName()).toBe('1 / 40');
    }
    outside.remove();
  });

  it('always has the forty boxes to go round', async () => {
    const { load, button, boxName, press } = setup();
    await load([copy(1, 1, 1, 0)]);

    expect((button('Previous box') as HTMLButtonElement).disabled).toBe(false);
    expect((button('Next box') as HTMLButtonElement).disabled).toBe(false);
    await press('ArrowRight');
    expect(boxName()).toBe('2 / 40');
  });

  it('opens a menu on a click and closes it on a second click, outside or with Escape', async () => {
    const { fixture, element, load, slot, choose, press } = setup();
    await load();
    const menu = () => element.querySelector('[data-menu]');

    await choose(1);
    expect(menu()?.getAttribute('aria-label')).toBe('Actions for Ivysaur');
    expect([...menu()!.querySelectorAll('button')].map((b) => b.textContent?.trim())).toEqual([
      'Data',
      'To the team',
      'Protect',
      'Select several',
      'Release',
    ]);
    expect(snapshotHtml(element)).toMatchSnapshot();

    await choose(1);
    expect(menu()).toBeNull();

    await choose(0);
    expect(slot(0).querySelector('button')!.getAttribute('aria-expanded')).toBe('true');
    // Another copy takes the menu
    await choose(7);
    expect(slot(0).querySelector('button')!.getAttribute('aria-expanded')).toBe('false');
    expect(slot(7).querySelector('button')!.getAttribute('aria-expanded')).toBe('true');

    element.querySelector<HTMLElement>('[data-testid="box-name"]')!.click();
    await fixture.whenStable();
    expect(menu()).toBeNull();

    await choose(0);
    await press('Escape');
    await fixture.whenStable();
    expect(menu()).toBeNull();
    await choose(0);
    await press('ArrowRight');
    expect(menu()).toBeNull();
  });

  it('opens the screen with the data of a copy from the menu', async () => {
    const { element, load, choose } = setup();
    await load();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    await choose(0);
    element.querySelector<HTMLButtonElement>('[data-menu] button')!.click();

    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/box', expect.any(Number)]);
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
    expect(boxName()).toBe('1 / 40');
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
      http
        .expectOne(COPIES_URL)
        .flush({ copies: [COPIES[0], COPIES[1], COPIES[3]], boxSize: 30, boxes: 40 });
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

  it('protects a copy from the menu, shows a padlock on it and does not let it be released', async () => {
    const { fixture, element, http, load, click, choose, slot } = setup();
    await load();
    const lock = () => slot(1).querySelector('[data-testid="lock"]');

    await choose(1);
    await click('Protect');
    expect(lock()).not.toBeNull();
    const request = await vi.waitFor(() => http.expectOne(`${COPIES_URL}/2/protected`));
    expect(request.request.body).toEqual({ protected: true });
    request.flush({
      copies: COPIES.map((each) => ({ ...each, protected: each.id === 2 })),
      boxSize: 30,
      boxes: 40,
    });
    await fixture.whenStable();

    expect(slot(1).querySelector('button')?.getAttribute('aria-label')).toBe(
      'Ivysaur, No. 002, slot 2, protected',
    );
    await choose(1);
    expect(
      element.querySelector('[data-testid="preview-protected"]')?.getAttribute('aria-label'),
    ).toContain('Protected');
    const release = [...element.querySelectorAll<HTMLButtonElement>('[data-menu] button')].at(-1)!;
    expect(release.disabled).toBe(true);
    expect(release.title).toBe('Take the protection off to release it');
    expect(snapshotHtml(element)).toMatchSnapshot();

    await click('Unprotect');
    expect(lock()).toBeNull();
    const again = await vi.waitFor(() => http.expectOne(`${COPIES_URL}/2/protected`));
    expect(again.request.body).toEqual({ protected: false });
  });

  it('picks several copies with clicks and leaves the selection with Done or Escape', async () => {
    const { fixture, element, load, click, choose, slot, button, press } = setup();
    await load();
    const count = () =>
      element.querySelector('[data-testid="selected-count"]')?.textContent?.trim();
    const pressed = () =>
      [0, 1, 7].map((index) => slot(index).querySelector('button')?.getAttribute('aria-pressed'));

    await choose(0);
    await click('Select several');
    expect(count()).toBe('1 selected');
    await choose(7);
    expect(count()).toBe('2 selected');
    expect(pressed()).toEqual(['true', 'false', 'true']);
    expect(element.querySelector('[data-menu]')).toBeNull();
    expect(button('Sort box')).toBeUndefined();
    expect(snapshotHtml(element)).toMatchSnapshot();

    await choose(7);
    expect(count()).toBe('1 selected');
    await press('Escape');
    await fixture.whenStable();
    expect(count()).toBeUndefined();
    expect(pressed()).toEqual([null, null, null]);

    await choose(1);
    await click('Select several');
    await click('Done');
    expect(count()).toBeUndefined();
    expect(button('Sort box')).toBeDefined();
  });

  it('stays on its box when its last copy is released', async () => {
    const { fixture, element, http, load, click, boxName } = setup();
    await load();
    await click('Next box');
    expect(boxName()).toBe('2 / 40');

    const release = TestBed.inject(CaptureStore).releaseCopy(COPIES[3]);
    http.expectOne(`${COPIES_URL}/4`).flush({ pokemonId: 1, quantity: 2 });
    await release;
    TestBed.tick();
    http.expectOne(COPIES_URL).flush({ copies: COPIES.slice(0, 3), boxSize: 30, boxes: 40 });
    await fixture.whenStable();

    expect(boxName()).toBe('2 / 40');
    expect(element.querySelector('[data-testid="slots"] button')).toBeNull();
  });

  it('shows an empty box without any notice', async () => {
    const { element, load, boxName, filled } = setup();

    await load([]);

    expect(boxName()).toBe('1 / 40');
    expect(filled()).toEqual([]);
    expect(element.querySelector('app-empty-state')).toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('lets the trainer retry when the copies cannot be loaded', async () => {
    const { fixture, element, http, button } = setup();
    http.expectOne(CAPTURES_URL).flush({ captures: [] });
    http.expectOne(COPIES_URL).flush('boom', { status: 500, statusText: 'Error' });
    http.expectOne(POKEMON_LIST_URL).flush(pokemonListResponse('bulbasaur'));
    await fixture.whenStable();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Could not load');
    expect(element.querySelector('[data-testid="slots"]')).toBeNull();

    button('Retry')!.click();
    TestBed.tick();
    http.expectOne(COPIES_URL).flush({ copies: [copy(1, 1, 1, 0)], boxSize: 30, boxes: 40 });
    await fixture.whenStable();

    expect(element.querySelector('[role="alert"]')).toBeNull();
    expect(element.querySelectorAll('[data-testid="slots"] button')).toHaveLength(1);
  });

  it('lets the trainer retry when the pokemon list cannot be loaded', async () => {
    const { fixture, element, http, button } = setup();
    http.expectOne(CAPTURES_URL).flush({ captures: [] });
    http.expectOne(COPIES_URL).flush({ copies: COPIES, boxSize: 30, boxes: 40 });
    http.expectOne(POKEMON_LIST_URL).flush('boom', { status: 500, statusText: 'Error' });
    await fixture.whenStable();

    expect(element.querySelector('[role="alert"]')).not.toBeNull();
    button('Retry')!.click();
    TestBed.tick();
    http.expectOne(POKEMON_LIST_URL).flush(pokemonListResponse('bulbasaur', 'ivysaur'));
    await fixture.whenStable();

    expect(element.querySelectorAll('[data-testid="slots"] button')).toHaveLength(3);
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

      request.flush({ copies: sorted, boxSize: 30, boxes: 40 });
      await vi.waitFor(() => expect(saving().textContent?.trim()).toBe(''));
      await fixture.whenStable();
      expect(boxName()).toBe('2 / 40');
    });

    it('warns before sorting every box, and does nothing when the trainer cancels', async () => {
      const { fixture, element, http, load, click, press, boxName } = setup();
      await load();

      await click('Sort all');
      expect(element.querySelector('app-confirm-dialog')?.textContent).toContain('Sort every box?');
      expect(snapshotHtml(element)).toMatchSnapshot();
      // The keys of the warning are not the keys of the box
      await press('d');
      expect(boxName()).toBe('1 / 40');

      element.querySelector<HTMLButtonElement>('app-confirm-dialog button')!.click();
      await fixture.whenStable();
      expect(element.querySelector('app-confirm-dialog')).toBeNull();
      http.expectNone(`${COPIES_URL}/sort`);

      await click('Sort all');
      const buttons = element.querySelectorAll<HTMLButtonElement>('app-confirm-dialog button');
      expect(buttons).toHaveLength(3);
      buttons[2].click();
      await fixture.whenStable();
      const request = await sortRequest(http);
      expect(request.request.body).toEqual({});
      expect(element.querySelector('app-confirm-dialog')).toBeNull();
      request.flush({ copies: sorted, boxSize: 30, boxes: 40 });
      await fixture.whenStable();
    });

    it('shows the spinner while a move is saved and an error when sorting fails', async () => {
      const { fixture, element, http, load, click } = setup();
      await load();

      await click('Sort box');
      (await sortRequest(http)).flush('boom', { status: 500, statusText: 'Error' });
      await vi.waitFor(() => {
        TestBed.tick();
        http.expectOne(COPIES_URL).flush({ copies: COPIES, boxSize: 30, boxes: 40 });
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

    it('marks a shiny copy in its slot and while it is dragged, and shows its shiny sprite', async () => {
      const context = setup();
      const { element, load, slot } = context;
      await load([{ ...copy(1, 1, 1, 0), shiny: true, protected: true }, copy(2, 2, 1, 1)]);

      expect(slot(0).querySelector('[data-testid="shiny-mark"]')?.textContent?.trim()).toBe('✦');
      expect(slot(0).querySelector('[data-testid="lock"]')).not.toBeNull();
      expect(slot(1).querySelector('[data-testid="shiny-mark"]')).toBeNull();

      await drag(context, 0, slot(5), false);
      expect(element.querySelector('[data-testid="drag-shiny"]')).not.toBeNull();
      expect(
        element.querySelector('[data-testid="preview-sprite"]')?.getAttribute('src'),
      ).toContain('/sprites/pokemon/shiny/1.png');
      expect(
        snapshotHtml(element.querySelector<HTMLElement>('[data-testid="drag-ghost"]')!),
      ).toMatchSnapshot();
      fire('pointercancel', document, 40, 40);
    });

    it('moves a copy to a free slot and keeps the answer of the API', async () => {
      const context = setup();
      const { fixture, element, http, load, slot, filled } = context;
      await load();

      await drag(context, 0, slot(5), false);
      expect(
        element.querySelector<HTMLElement>('[data-testid="drag-ghost"]')?.getAttribute('style'),
      ).toBe('left: 40px; top: 40px;');
      expect(slot(5).querySelector('.pg-slot')!.className).toContain('pg-sel');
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
        boxes: 40,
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
      request.flush({ copies: COPIES, boxSize: 30, boxes: 40 });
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
        http.expectOne(COPIES_URL).flush({ copies: COPIES, boxSize: 30, boxes: 40 });
      });
      await fixture.whenStable();

      expect(filled()).toEqual([0, 1, 7]);
      expect(element.querySelector('[role="alert"]')?.textContent).toContain('could not be moved');
    });

    it('does nothing when the copy is dropped outside the slots', async () => {
      const context = setup();
      const { fixture, element, http, load, filled } = context;
      await load();

      await drag(context, 0, element.querySelector('[data-testid="box-name"]'));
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
      expect(boxName()).toBe('1 / 40');
      // Still over the arrow: the next box comes up after the delay, and the one after it
      vi.advanceTimersByTime(ARROW_HOVER_MS);
      TestBed.tick();
      expect(boxName()).toBe('2 / 40');
      fire('pointermove', document, 41, 41);
      vi.advanceTimersByTime(ARROW_HOVER_MS);
      TestBed.tick();
      expect(boxName()).toBe('3 / 40');
      vi.advanceTimersByTime(ARROW_HOVER_MS);
      TestBed.tick();
      expect(boxName()).toBe('4 / 40');

      // Leaving the arrow stops it
      under(slot(3));
      fire('pointermove', document, 60, 60);
      vi.advanceTimersByTime(ARROW_HOVER_MS * 3);
      TestBed.tick();
      expect(boxName()).toBe('4 / 40');
      fire('pointerup', document, 60, 60);
      vi.useRealTimers();
      await fixture.whenStable();

      expect(
        [...element.querySelectorAll('[data-testid="slots"] > li')].flatMap((item, index) =>
          item.querySelector('button') ? [index] : [],
        ),
      ).toEqual([3]);
      const request = await sent(http, 1);
      expect(request.request.body).toEqual({ box: 4, slot: 3 });
      request.flush({
        copies: [COPIES[1], COPIES[2], copy(4, 1, 2, 0), copy(1, 1, 4, 3)],
        boxSize: 30,
        boxes: 40,
      });
      await fixture.whenStable();
    });

    const trash = (element: HTMLElement) => element.querySelector<HTMLElement>('[data-trash]')!;
    const lid = (element: HTMLElement) =>
      element.querySelector('[data-testid="trash-bin"]')?.getAttribute('data-state');

    /** Starts picking several copies from the menu of the first one */
    async function select(context: Context, ...indexes: number[]) {
      const [first, ...others] = indexes;
      await context.choose(first);
      await context.click('Select several');
      for (const index of others) {
        await context.choose(index);
      }
    }

    it('moves the selected copies together to the free slots from where they are dropped', async () => {
      const context = setup();
      const { fixture, element, http, load, slot, filled } = context;
      await load();
      await select(context, 0, 1);

      await drag(context, 0, slot(10), false);
      expect(element.querySelector('[data-testid="drag-count"]')?.textContent?.trim()).toBe('2');
      fire('pointerup', document, 40, 40);
      await fixture.whenStable();
      expect(filled()).toEqual([7, 10, 11]);

      const request = await vi.waitFor(() => http.expectOne(`${COPIES_URL}/move`));
      expect(request.request.body).toEqual({ copyIds: [1, 2], box: 1, slot: 10 });
      request.flush({
        copies: [copy(3, 1, 1, 7), copy(1, 1, 1, 10), copy(2, 2, 1, 11), COPIES[3]],
        boxSize: 30,
        boxes: 40,
      });
      await fixture.whenStable();
      expect(filled()).toEqual([7, 10, 11]);
      // The selection is kept after the move
      expect(element.querySelector('[data-testid="selected-count"]')?.textContent).toContain('2');
    });

    it('opens the bin under a dragged copy and releases it after a warning, without a captcha', async () => {
      const context = setup();
      const { fixture, element, http, load, click, filled } = context;
      await load();
      expect(lid(element)).toBe('closed');

      await drag(context, 7, trash(element), false);
      expect(lid(element)).toBe('open');
      expect(snapshotHtml(trash(element))).toMatchSnapshot();
      fire('pointerup', document, 40, 40);
      await fixture.whenStable();
      expect(lid(element)).toBe('closed');
      expect(element.querySelector('app-release-captcha')).toBeNull();
      expect(element.querySelector('#confirm-dialog-title')?.textContent).toContain(
        'Release Bulbasaur?',
      );
      expect(element.querySelector('#confirm-dialog-message')?.textContent?.trim()).toBe(
        'They will be gone for good and cannot be brought back.',
      );

      await click('Cancel');
      expect(element.querySelector('app-confirm-dialog')).toBeNull();
      http.expectNone(`${COPIES_URL}/release`);

      await drag(context, 7, trash(element));
      await click('Release');
      const request = http.expectOne(`${COPIES_URL}/release`);
      expect(request.request.body).toEqual({ copyIds: [3] });
      request.flush({ copies: [COPIES[0], COPIES[1], COPIES[3]], boxSize: 30, boxes: 40 });
      await vi.waitFor(async () => {
        await fixture.whenStable();
        expect(filled()).toEqual([0, 1]);
      });
    });

    it('says what the recycling gave for the released ones, and what did not fit', async () => {
      const context = setup();
      const { fixture, http, load, click } = context;
      await load();

      await drag(context, 7, trash(context.element));
      await click('Release');
      http.expectOne(`${COPIES_URL}/release`).flush({
        copies: [COPIES[0], COPIES[1], COPIES[3]],
        boxSize: 30,
        boxes: 40,
        recycled: { materials: [{ itemId: 'red-apricorn', quantity: 2 }], lost: 1 },
      });

      await vi.waitFor(async () => {
        await fixture.whenStable();
        expect(
          TestBed.inject(ToastService)
            .toasts()
            .map(({ ok, message }) => [ok, message]),
        ).toEqual([
          [true, 'Recycling: 2 × Red Apricorn'],
          [false, 'Inventory full: 1 without material'],
        ]);
      });
    });

    it('warns about the items of the ones dropped in the bin', async () => {
      const context = setup();
      const { fixture, element, load } = context;
      await loadHeldItems();
      await load([...COPIES.slice(0, 2), { ...COPIES[2], heldItem: 'leftovers' }, COPIES[3]]);

      await drag(context, 7, trash(element));
      await fixture.whenStable();
      expect(element.querySelector('app-leaving-items')!.textContent!.trim()).toBe(
        'It holds Leftovers. When released, it goes back to your Bag.',
      );
    });

    it('keeps protected copies out of the bin', async () => {
      const context = setup();
      const { fixture, element, http, load, click } = context;
      await load([{ ...COPIES[0], protected: true }, ...COPIES.slice(1)]);

      await drag(context, 0, trash(element), false);
      expect(lid(element)).toBe('refusing');
      fire('pointerup', document, 40, 40);
      await fixture.whenStable();
      expect(element.querySelector('[role="alert"]')?.textContent).toContain(
        'Protected Pokémon cannot go in the trash bin.',
      );
      expect(element.querySelector('app-confirm-dialog')).toBeNull();

      // A click on the bin does nothing without a selection
      trash(element).click();
      await fixture.whenStable();
      expect(element.querySelector('app-confirm-dialog')).toBeNull();

      await select(context, 0);
      trash(element).click();
      await fixture.whenStable();
      expect(element.querySelector('app-confirm-dialog')).toBeNull();

      await context.choose(1);
      trash(element).dispatchEvent(new Event('pointerenter'));
      await fixture.whenStable();
      expect(lid(element)).toBe('open');
      trash(element).dispatchEvent(new Event('pointerleave'));
      await fixture.whenStable();
      expect(lid(element)).toBe('closed');

      trash(element).click();
      await fixture.whenStable();
      expect(element.querySelector('#confirm-dialog-title')?.textContent).toContain(
        'Release Ivysaur?',
      );
      expect(element.querySelector('#confirm-dialog-message')?.textContent).toContain(
        'The 1 protected ones will stay in the Box.',
      );
      element.querySelector<HTMLButtonElement>('app-confirm-dialog [data-confirm]')!.click();
      await fixture.whenStable();
      const request = http.expectOne(`${COPIES_URL}/release`);
      expect(request.request.body).toEqual({ copyIds: [2] });
      expect(element.querySelector('[data-testid="selected-count"]')).toBeNull();
    });

    it('asks once for several copies dropped in the bin together', async () => {
      const context = setup();
      const { fixture, element, load } = context;
      await load();
      await select(context, 0, 7);

      await drag(context, 0, trash(element));
      expect(element.querySelector('#confirm-dialog-title')?.textContent).toContain(
        'Release 2 Pokémon?',
      );
      // The arrows do not change the box behind the warning
      element
        .querySelector('dialog')!
        .dispatchEvent(new KeyboardEvent('keydown', { key: 'd', bubbles: true }));
      await fixture.whenStable();
      expect(context.boxName()).toBe('1 / 40');
    });

    it('stops listening to the pointer when the box closes', async () => {
      const context = setup();
      const { fixture, load, slot } = context;
      await load();

      fire('pointerdown', slot(0).querySelector('button')!, 10, 10);
      const remove = vi.spyOn(document, 'removeEventListener');
      fixture.destroy();

      expect(
        remove.mock.calls.map(([type]) => type).filter((type) => type.startsWith('pointer')),
      ).toEqual(['pointermove', 'pointerup', 'pointercancel']);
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

  describe('team', () => {
    const TEAM_URL = `${CAPTURES_URL}/team`;
    const member = (id: number, pokemonId: number, teamSlot: number, level = 12): PokemonCopy =>
      copyOf({ id, pokemonId, box: null, slot: null, teamSlot, level });

    const fire = (type: string, target: EventTarget, x: number, y: number) =>
      target.dispatchEvent(
        new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y }),
      );

    /** Drags a button over [to] and lets it go there */
    async function drop(context: Context, source: HTMLElement, to: Element | null) {
      fire('pointerdown', source, 10, 10);
      Object.defineProperty(document, 'elementFromPoint', { value: () => to, configurable: true });
      fire('pointermove', document, 40, 40);
      await context.fixture.whenStable();
      fire('pointerup', document, 40, 40);
      await context.fixture.whenStable();
    }

    const places = (element: HTMLElement) =>
      [...element.querySelectorAll('[data-team-slot]')].map(
        (place) => place.querySelector('button')?.getAttribute('aria-label') ?? null,
      );

    /** The team that was sent, answered with [answer] */
    async function sentTeam(http: HttpTestingController, answer: PokemonCopy[]) {
      let request!: ReturnType<HttpTestingController['expectOne']>;
      await vi.waitFor(() => {
        request = http.expectOne(TEAM_URL);
      });
      request.flush({ copies: answer, boxSize: 30, boxes: 40 });
      return request.request.body;
    }

    it('shows the team in its order, out of the Boxes, with static sprites and levels', async () => {
      const context = setup();
      const { element, load, filled } = context;
      await load([
        member(5, 2, 0, 60),
        { ...member(6, 1, 1, 20), shiny: true, nickname: 'Leafy' },
        copy(1, 1, 1, 0),
      ]);

      expect(element.querySelector('[data-testid="team-count"]')?.textContent?.trim()).toBe(
        '2 / 6',
      );
      expect(places(element)).toEqual([
        'Ivysaur, level 60',
        'Leafy, level 20',
        null,
        null,
        null,
        null,
      ]);
      const members = element.querySelectorAll('[data-testid="team-member"]');
      expect(members[0].querySelector('img')?.getAttribute('src')).toContain('/pokemon/2.png');
      expect(members[1].querySelector('img')?.getAttribute('src')).toContain('/shiny/1.png');
      expect(members[1].querySelector('[data-testid="team-level"] span')?.textContent?.trim()).toBe(
        'Lv.20',
      );
      expect(filled()).toEqual([0]);
      expect(
        snapshotHtml(element.querySelector<HTMLElement>('[data-testid="team"]')!),
      ).toMatchSnapshot();

      // Its panel says where it is and lets it go back to the Boxes
      (members[1] as HTMLButtonElement).click();
      await context.fixture.whenStable();
      const preview = element.querySelector('[data-testid="preview"]')!;
      expect(element.querySelector('[data-testid="preview-name"]')?.textContent?.trim()).toBe(
        'Leafy',
      );
      expect(preview.textContent).toContain('Team, place 2');
      expect(preview.textContent).toContain('Bulbasaur');
      expect(
        element.querySelector('[data-testid="preview-sprite"]')?.getAttribute('src'),
      ).toContain('/shiny/1.png');
      expect(snapshotHtml(preview as HTMLElement)).toMatchSnapshot();
    });

    it('puts a copy last in the team from its menu and takes it out from its panel', async () => {
      const context = setup();
      const { element, http, load, choose, filled } = context;
      await load([member(5, 2, 0), copy(1, 1, 1, 0), copy(2, 1, 1, 3)]);

      await choose(3);
      element.querySelector<HTMLButtonElement>('[data-testid="menu-join-team"]')!.click();
      await context.fixture.whenStable();
      // The Box shows it before the API answers
      expect(filled()).toEqual([0]);
      expect(places(element).slice(0, 2)).toEqual(['Ivysaur, level 12', 'Bulbasaur, level 5']);
      expect(await sentTeam(http, [member(5, 2, 0), member(2, 1, 1), copy(1, 1, 1, 0)])).toEqual({
        copyIds: [5, 2],
      });

      element.querySelector<HTMLButtonElement>('[data-testid="preview-leave-team"]')!.click();
      await context.fixture.whenStable();
      // It goes to the first free slot
      expect(filled()).toEqual([0, 1]);
      expect(await sentTeam(http, [member(5, 2, 0), copy(1, 1, 1, 0), copy(2, 1, 1, 1)])).toEqual({
        copyIds: [5],
      });
      http.verify();
    });

    it('takes no Pokémon that works in the farm, and no seventh one from the menu', async () => {
      const context = setup();
      const { element, http, load, choose } = context;
      const full = [0, 1, 2, 3, 4, 5].map((place) => member(10 + place, 1, place));
      await load([...full, copy(1, 1, 1, 0), { ...copy(2, 2, 1, 1), working: true }]);

      await choose(0);
      const join = element.querySelector<HTMLButtonElement>('[data-testid="menu-join-team"]')!;
      expect(join.disabled).toBe(true);
      expect(join.title).toContain('already has 6');

      await drop(context, context.slot(1).querySelector('button')!, null);
      await drop(
        context,
        element.querySelector<HTMLElement>('[data-testid="team-member"]')!,
        context.slot(1),
      );
      expect(element.textContent).toContain('cannot join the team');
      http.expectNone(TEAM_URL);
    });

    it('drags copies into the team, reorders it and sends a member to a slot of the box', async () => {
      const context = setup();
      const { element, http, load, slot, filled } = context;
      await load([member(5, 2, 0), member(6, 1, 1), copy(1, 1, 1, 0), copy(2, 2, 1, 4)]);
      const team = (index: number) =>
        element.querySelector<HTMLElement>(`[data-team-slot="${index}"]`)!;

      // On an empty place it goes last
      await drop(context, slot(0).querySelector('button')!, team(4));
      expect(
        await sentTeam(http, [member(5, 2, 0), member(6, 1, 1), member(1, 1, 2), copy(2, 2, 1, 4)]),
      ).toEqual({
        copyIds: [5, 6, 1],
      });

      // A member dropped on another place changes places with the ones between
      await drop(context, team(2).querySelector('button')!, team(0));
      expect(
        (
          await sentTeam(http, [
            member(1, 1, 0),
            member(5, 2, 1),
            member(6, 1, 2),
            copy(2, 2, 1, 4),
          ])
        ).copyIds,
      ).toEqual([1, 5, 6]);

      // On a copy of the box they swap: the copy takes its place in the team
      await drop(context, team(0).querySelector('button')!, slot(4));
      expect(filled()).toEqual([4]);
      expect(
        await sentTeam(http, [member(2, 2, 0), member(5, 2, 1), member(6, 1, 2), copy(1, 1, 1, 4)]),
      ).toEqual({ copyIds: [2, 5, 6], to: { box: 1, slot: 4 } });
      http.verify();
    });

    it('does not let two of the team hold the same item, and says why', async () => {
      const context = setup();
      const { element, http, load, slot } = context;
      const holding = { ...COPIES[0], heldItem: 'leftovers' };
      await load([{ ...member(10, 2, 0), heldItem: 'leftovers' }, holding]);

      await drop(
        context,
        slot(0).querySelector('button')!,
        element.querySelector('[data-team-slot="1"]'),
      );
      expect(element.querySelector('[role="alert"]')!.textContent).toContain(
        'A team cannot repeat an item',
      );
      http.expectNone(TEAM_URL);
    });

    it('says why when it is the server who finds the item repeated', async () => {
      const context = setup();
      const { fixture, element, http, load, slot } = context;
      await load([member(10, 2, 0), COPIES[0]]);

      await drop(
        context,
        slot(0).querySelector('button')!,
        element.querySelector('[data-team-slot="1"]'),
      );
      await vi.waitFor(() =>
        http
          .expectOne(TEAM_URL)
          .flush({ error: '', code: 'ITEM_REPEATED' }, { status: 409, statusText: 'Conflict' }),
      );
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(element.querySelector('[role="alert"]')!.textContent).toContain(
          'A team cannot repeat an item',
        );
      });
    });

    it('releases a member dropped in the bin after the warning', async () => {
      const context = setup();
      const { element, http, load } = context;
      await load([member(5, 2, 0), copy(1, 1, 1, 0)]);

      await drop(
        context,
        element.querySelector<HTMLElement>('[data-testid="team-member"]')!,
        element.querySelector('[data-trash]'),
      );
      await context.click('Release');
      const request = http.expectOne(`${COPIES_URL}/release`);
      expect(request.request.body).toEqual({ copyIds: [5] });
      request.flush({ copies: [copy(1, 1, 1, 0)], boxSize: 30, boxes: 40 });
      await vi.waitFor(() => {
        context.fixture.detectChanges();
        expect(element.querySelector('[data-testid="team-member"]')).toBeNull();
      });
    });
  });

  it('lets a visitor see, sort and release, but asks them to log in for a team', async () => {
    localStorage.setItem(GUEST_PROGRESS_KEY, JSON.stringify({ copies: COPIES, trainer: {} }));
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(BoxComponent);
    TestBed.tick();
    TestBed.inject(HttpTestingController)
      .expectOne(POKEMON_LIST_URL)
      .flush(pokemonListResponse('bulbasaur', 'ivysaur'));
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    const team = element.querySelector('[data-testid="team"]')!;
    expect(team.textContent).toContain('Log in to make your team.');
    expect(team.querySelector('[data-team-slot]')).toBeNull();
    const logIn = vi
      .spyOn(TestBed.inject(AuthStore), 'openLogin')
      .mockImplementation(() => undefined);
    team.querySelector('button')!.click();
    expect(logIn).toHaveBeenCalled();

    element.querySelector<HTMLButtonElement>('[data-slot="0"] button')!.click();
    await fixture.whenStable();
    expect(element.querySelector('[data-testid="menu-join-team"]')).toBeNull();
    expect(element.querySelector('[data-testid="menu-protect"]')).not.toBeNull();
    expect(element.querySelector('[data-release]')).not.toBeNull();
  });
});
