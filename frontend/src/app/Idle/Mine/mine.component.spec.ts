import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Mine } from '../../models/mine.model';
import { MINE_URL } from '../../services/mine.service';
import { PHONE_SCREEN } from '../../shared/phone-screen';
import { NO_MOTION } from '../../shared/reduced-motion';
import { ToastService } from '../../shared/Toast/toast.service';
import { snapshotHtml } from '../../testing/html';
import { settle } from '../../testing/inventory';
import { boardOf, flushFrame, flushMine, mineOf } from '../../testing/mine';
import { SoundService } from '../../sound/sound.service';
import { ASH_SESSION, storeSession } from '../../testing/session';
import { COLLAPSE_MS, MineComponent } from './mine.component';

const EXPEDITION = `${MINE_URL}/expedition`;

describe('MineComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.useRealTimers();
  });

  async function setup({
    mine = {} as Partial<Mine>,
    loggedIn = true,
    phone = false,
    reducedMotion = true,
  } = {}) {
    storeSession(loggedIn ? ASH_SESSION : null);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PHONE_SCREEN, useValue: () => phone },
        { provide: NO_MOTION, useValue: () => reducedMotion },
      ],
    });
    const fixture = TestBed.createComponent(MineComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    if (loggedIn) {
      await flushMine(http, mine);
      await flushFrame(http);
    }
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
      element.querySelector<T>(selector);
    const text = (selector: string) => find(selector)?.textContent?.replace(/\s+/g, ' ').trim();
    const render = async () => {
      await settle();
      await settle();
      await fixture.whenStable();
    };
    const click = async (selector: string) => {
      find(selector)!.click();
      await render();
    };
    const answer = async (
      url: string,
      body: unknown,
      options?: { status: number; statusText: string },
    ) => {
      await settle();
      http.expectOne(url).flush(body as object, options);
      await render();
    };
    const toasts = () =>
      TestBed.inject(ToastService)
        .toasts()
        .map(({ message }) => message);
    const main = () => find('main')!;
    return { element, http, find, text, click, answer, render, toasts, main };
  }

  it('asks visitors to log in', async () => {
    const { main, http } = await setup({ loggedIn: false });

    http.expectNone(MINE_URL);
    expect(snapshotHtml(main())).toMatchSnapshot();
  });

  it('shows the energy, the pickaxes and only the materials already found', async () => {
    const { main, text, find } = await setup({ mine: { energy: 75, secondsToNext: 372 } });

    expect(text('[data-energy]')).toBe('75 / 100');
    expect(text('[data-refill]')).toBe('Next energy (+25) in 06:12');
    expect(text('[data-odd="copper"]')).toBe('Copper44 %');
    // The six pickaxes use their own pictures, and the ones not bought show a lock
    expect(find('[data-pickaxe="wood"] img')!.getAttribute('src')).toBe(
      '/assets/ui/sprites/pico-madera.png',
    );
    expect(find('[data-pickaxe="iron"] [data-lock]')).not.toBeNull();
    expect(text('[data-odd="gold"]')).toBe('???1 %');
    expect(find<HTMLButtonElement>('[data-pickaxe="iron"]')!.disabled).toBe(true);
    expect(snapshotHtml(main())).toMatchSnapshot();
  });

  it('leaves out what the pickaxe never finds until it is known', async () => {
    const { find } = await setup({
      mine: {
        odds: [
          { itemId: 'copper', percent: 100, discovered: true },
          { itemId: 'gold', percent: 0, discovered: true },
          { itemId: 'diamond', percent: 0, discovered: false },
        ],
      },
    });

    expect(find('[data-odd="gold"]')).not.toBeNull();
    expect(find('[data-odd="diamond"]')).toBeNull();
  });

  it('cannot start without 5 of energy', async () => {
    const { find, text } = await setup({ mine: { energy: 4, secondsToNext: 30 } });

    expect(find<HTMLButtonElement>('[data-start]')!.disabled).toBe(true);
    expect(text('[data-cost]')).toBe('You do not have enough energy.');
  });

  it('starts with the narrow rock on a phone and says why it could not', async () => {
    const { click, answer, http, toasts, find } = await setup({ phone: true });

    await click('[data-start]');
    const request = http.expectOne(EXPEDITION);
    expect(request.request.body).toEqual({ layout: 'narrow' });
    request.flush({ code: 'NO_ENERGY' }, { status: 409, statusText: 'Conflict' });
    await answer(MINE_URL, mineOf());

    expect(toasts()).toEqual(['You do not have enough energy.']);
    await click('[data-start]');
    await answer(EXPEDITION, mineOf({ expedition: boardOf() }));
    expect(find('[data-cell="0"]')).not.toBeNull();
  });

  it('digs, grows the crack and shows what a collapse leaves', async () => {
    const { click, answer, find, text, main } = await setup({ mine: { expedition: boardOf() } });

    expect(snapshotHtml(main())).toMatchSnapshot();
    const play = vi.spyOn(TestBed.inject(SoundService), 'play');
    const played = () => play.mock.calls.map(([effect]) => effect);
    await click('[data-cell="1"]');
    expect(played()).toEqual(['pickHit', 'crackGrow', 'mineralFound']);
    expect(find('[data-cell="1"]')!.getAttribute('data-hits')).toBe('1');
    expect(find('[data-crack]')!.getAttribute('aria-valuenow')).toBe('33');
    expect(find('[data-mineral]')!.getAttribute('data-mineral')).toBe('unearthed');
    await answer(`${EXPEDITION}/hits`, {
      mine: mineOf(),
      result: { reason: 'collapsed', collected: [{ itemId: 'gold', quantity: 7 }] },
    });

    expect(text('[data-collected="gold"]')).toBe('Gold+7');
    expect(played().slice(3).sort()).toEqual(['digOver', 'mineCollapse']);
    expect(find<HTMLButtonElement>('[data-cell="0"]')!.disabled).toBe(true);
    expect(snapshotHtml(find('app-mine-result-dialog')!)).toMatchSnapshot();
    await click('[data-back]');
    expect(find('[data-start]')).not.toBeNull();
  });

  it('swings the pickaxe and brings the mine down before the result', async () => {
    const { click, answer, find } = await setup({
      mine: { expedition: boardOf() },
      reducedMotion: false,
    });

    await click('[data-cell="1"]');
    expect(find('[data-strike]')).not.toBeNull();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const collapse = {
      mine: mineOf(),
      result: { reason: 'collapsed', collected: [] },
    };
    const answered = answer(`${EXPEDITION}/hits`, collapse);
    await vi.advanceTimersByTimeAsync(10);
    await answered;
    expect(find('[data-rubble]')).not.toBeNull();
    expect(find('app-mine-result-dialog')).toBeNull();

    await vi.advanceTimersByTimeAsync(COLLAPSE_MS);
    vi.useRealTimers();
    await click('[data-cell="0"]');
    expect(find('[data-rubble]')).toBeNull();
    expect(find('app-mine-result-dialog')).not.toBeNull();
  });

  it('tinkles when energy comes back on the page', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    const { render } = await setup({ mine: { energy: 75, secondsToNext: 2 } });
    const play = vi.spyOn(TestBed.inject(SoundService), 'play');

    await vi.advanceTimersByTimeAsync(2000);
    await render();

    expect(play.mock.calls).toEqual([['energyBack']]);
  });

  it('warns before leaving, and leaves', async () => {
    const { click, answer, find, text } = await setup({ mine: { expedition: boardOf() } });

    await click('[data-leave]');
    expect(text('app-leave-mine-dialog [data-keep]')).toBe('Keep digging');
    await click('app-leave-mine-dialog [data-keep]');
    expect(find('app-leave-mine-dialog')).toBeNull();

    await click('[data-leave]');

    await click('app-leave-mine-dialog [data-close-x]');

    expect(find('app-leave-mine-dialog')).toBeNull();

    await click('[data-leave]');

    await click('app-leave-mine-dialog [data-confirm]');
    await answer(EXPEDITION, { mine: mineOf(), result: { reason: 'left', collected: [] } });
    expect(text('[data-nothing]')).toBe('You did not dig up any whole mineral.');
  });

  it('says when a hit or leaving fails', async () => {
    const { click, answer, toasts } = await setup({ mine: { expedition: boardOf() } });

    await click('[data-cell="6"]');
    await answer(`${EXPEDITION}/hits`, {}, { status: 500, statusText: 'Error' });
    await answer(MINE_URL, mineOf({ expedition: boardOf() }));
    await click('[data-leave]');
    await click('app-leave-mine-dialog [data-confirm]');
    await answer(EXPEDITION, {}, { status: 500, statusText: 'Error' });
    await answer(MINE_URL, mineOf({ expedition: boardOf() }));

    expect(toasts()).toEqual(['Could not hit the rock.', 'Could not leave the mine.']);
  });

  it('changes the pickaxe and reloads when the tab comes back', async () => {
    const { click, answer, find, toasts } = await setup();

    await click('[data-pickaxe="wood"]');
    await answer(`${MINE_URL}/pickaxe`, {}, { status: 409, statusText: 'Conflict' });
    await answer(MINE_URL, mineOf());
    expect(toasts()).toEqual(['Could not change the pickaxe.']);

    await click('[data-pickaxe="wood"]');
    await answer(`${MINE_URL}/pickaxe`, mineOf({ equipped: 'wood' }));
    expect(find('[data-pickaxe="wood"]')!.getAttribute('aria-pressed')).toBe('true');

    document.dispatchEvent(new Event('visibilitychange'));
    await answer(MINE_URL, mineOf({ energy: 50 }));
  });

  it('offers to try again when the mine does not load', async () => {
    storeSession(ASH_SESSION);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(MineComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    await settle();
    http.expectOne(MINE_URL).flush({}, { status: 500, statusText: 'Error' });
    await flushFrame(http);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    element.querySelector<HTMLButtonElement>('[data-failed] button')!.click();
    await settle();
    http.expectOne(MINE_URL).flush(mineOf());
    await settle();
    await fixture.whenStable();

    expect(element.querySelector('[data-start]')).not.toBeNull();
  });

  describe('with the ore detector', () => {
    it.each([
      [false, 'Ore detector: there is one under the marked cell'],
      [true, 'Detector: ore marked'],
    ])('marks the cell and says so, on a phone: %s', async (phone, message) => {
      const { element, text, find } = await setup({
        phone,
        mine: { expedition: boardOf({ detected: 1 }) },
      });

      expect(text('[data-detector]')).toBe(message);
      expect(find('[data-detected]')!.style.left).toBe('25%');
      expect(find('[data-detected]')!.getAttribute('aria-label')).toBe('There is an ore here');
      expect(snapshotHtml(element)).toMatchSnapshot();
    });

    it('stops marking the cell once it is open', async () => {
      const { find, click } = await setup({
        mine: { expedition: boardOf({ hardness: [1, 1, 3, 1, 1, 1, 1, 1], detected: 1 }) },
      });

      await click('[data-cell="1"]');

      expect(find('[data-detected]')).toBeNull();
      expect(find('[data-detector]')).toBeNull();
    });

    it('marks nothing without it', async () => {
      const { find } = await setup({ mine: { expedition: boardOf() } });

      expect(find('[data-detected]')).toBeNull();
      expect(find('[data-detector]')).toBeNull();
    });
  });
});
