import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Daycare } from '../../models/daycare.model';
import { CAPTURES_URL } from '../../services/capture.service';
import { DAYCARE_URL } from '../../services/daycare.service';
import { LanguageService } from '../../services/language.service';
import { ToastService } from '../../shared/Toast/toast.service';
import { SoundService } from '../../sound/sound.service';
import { AuthStore } from '../../store/auth.store';
import { FriendBattleStore } from '../../store/friend-battle.store';
import { daycareOf, pairOf } from '../../testing/daycare';
import { flushLists } from '../../testing/daycare-setup';
import { snapshotHtml } from '../../testing/html';
import { settle } from '../../testing/inventory';
import { flushFrame } from '../../testing/mine';
import { ASH_SESSION, storeSession } from '../../testing/session';
import { DaycareComponent } from './daycare.component';

describe('DaycareComponent', () => {
  const inside = signal(false);

  beforeEach(() => inside.set(false));
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  async function setup(daycare: Partial<Daycare> | 'error' | null = {}, loggedIn = true) {
    storeSession(loggedIn ? ASH_SESSION : null);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    Object.defineProperty(TestBed.inject(FriendBattleStore), 'inside', { value: inside });
    TestBed.inject(LanguageService).use('en');
    const play = vi.spyOn(TestBed.inject(SoundService), 'play').mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(DaycareComponent);
    const element = fixture.nativeElement as HTMLElement;
    const http = TestBed.inject(HttpTestingController);
    const stable = async () => {
      await settle();
      fixture.detectChanges();
      flushLists(http);
      http.match(CAPTURES_URL).forEach((request) => request.flush({ captures: [] }));
      // What the title bar asks for, which the requests for the daycare wait behind
      await flushFrame(http);
      await settle();
      fixture.detectChanges();
    };
    fixture.detectChanges();
    if (loggedIn && daycare !== null) {
      await settle();
      const request = http.expectOne(DAYCARE_URL);
      if (daycare === 'error') {
        request.error(new ProgressEvent('error'));
      } else {
        request.flush(daycareOf(daycare));
      }
    }
    await stable();
    const click = async (selector: string) => {
      element.querySelector<HTMLButtonElement>(selector)!.click();
      await stable();
    };
    const main = () => element.querySelector('main')!;
    return { fixture, element, http, play, stable, click, main };
  }

  it('asks visitors to log in', async () => {
    const { element, click, http, main } = await setup(null, false);
    const logIn = vi
      .spyOn(TestBed.inject(AuthStore), 'openLogin')
      .mockImplementation(() => undefined);

    expect(snapshotHtml(main())).toMatchSnapshot();
    await click('[data-guest] button');
    expect(logIn).toHaveBeenCalled();
    expect(element.querySelector('[data-place]')).toBeNull();
    http.expectNone(DAYCARE_URL);
  });

  it('says it is loading', async () => {
    const { element } = await setup(null);

    expect(element.querySelector('[data-loading]')).not.toBeNull();
  });

  it('offers to try again after a network error', async () => {
    const { element, http, click, stable, main } = await setup('error');
    expect(snapshotHtml(main())).toMatchSnapshot();

    await click('[data-failed] button');
    http.expectOne(DAYCARE_URL).flush(daycareOf());
    await stable();

    expect(element.querySelector('[data-free]')).not.toBeNull();
  });

  it('shows a free place and two locked ones', async () => {
    const { element, main } = await setup();

    expect(element.querySelectorAll('[data-free]')).toHaveLength(1);
    expect(element.querySelectorAll('[data-locked]')).toHaveLength(2);
    expect(snapshotHtml(main())).toMatchSnapshot();
  });

  it('shows three couples, each at its stage', async () => {
    const { element, main } = await setup({
      slots: 3,
      pairs: [
        pairOf('ready'),
        pairOf('incubating', { id: 11, slot: 2 }),
        pairOf('breeding', {
          id: 12,
          slot: 3,
          parents: [
            { copyId: 5, pokemonId: 147, shiny: true, gender: 'female', nickname: 'Nessie' },
            { copyId: 6, pokemonId: 132, shiny: false, gender: null, nickname: null },
          ],
        }),
      ],
    });

    expect(element.querySelector('[data-locked]')).toBeNull();
    expect([...element.querySelectorAll('[data-open]:not([disabled])')]).toHaveLength(1);
    expect(snapshotHtml(main())).toMatchSnapshot();
  });

  it('takes a couple with no egg back at once', async () => {
    const { element, http, click, stable, play } = await setup({ pairs: [pairOf('breeding')] });

    await click('[data-take-back]');
    expect(element.querySelector('app-confirm-dialog')).toBeNull();
    const request = http.expectOne(`${DAYCARE_URL}/pairs/10`);
    expect(request.request.method).toBe('DELETE');
    request.flush(daycareOf());
    await stable();

    expect(element.querySelector('[data-free]')).not.toBeNull();
    expect(play).toHaveBeenLastCalledWith('withdraw');
  });

  it.each(['incubating', 'ready'] as const)(
    'asks before losing an egg that is %s',
    async (stage) => {
      const { element, http, click, stable } = await setup({ pairs: [pairOf(stage)] });

      await click('[data-take-back]');
      expect(snapshotHtml(element.querySelector('app-confirm-dialog')!)).toMatchSnapshot();
      await click('app-confirm-dialog [data-close-x]');
      expect(element.querySelector('app-confirm-dialog')).toBeNull();
      http.expectNone(`${DAYCARE_URL}/pairs/10`);

      await click('[data-take-back]');
      await click('app-confirm-dialog [data-confirm]');
      http.expectOne(`${DAYCARE_URL}/pairs/10`).flush(daycareOf());
      await stable();

      expect(element.querySelector('[data-free]')).not.toBeNull();
    },
  );

  it('tells when the couple could not be taken back', async () => {
    const { http, click, stable } = await setup({ pairs: [pairOf('breeding')] });
    const error = vi.spyOn(TestBed.inject(ToastService), 'error');

    await click('[data-take-back]');
    http.expectOne(`${DAYCARE_URL}/pairs/10`).error(new ProgressEvent('error'));
    await settle();
    http.expectOne(DAYCARE_URL).flush(daycareOf({ pairs: [pairOf('breeding')] }));
    await stable();

    expect(error).toHaveBeenCalledWith('The couple could not be taken back');
  });

  it('leaves the chosen couple, and tells when it cannot', async () => {
    const { fixture, element, http, click, stable, play } = await setup();
    const error = vi.spyOn(TestBed.inject(ToastService), 'error');
    const chosen = () => fixture.debugElement.query((node) => node.name === 'app-choose-pair');

    await click('[data-choose]');
    chosen().triggerEventHandler('chosen', [1, 2]);
    await stable();
    const request = http.expectOne(`${DAYCARE_URL}/pairs`);
    expect(request.request.body).toEqual({ copyIds: [1, 2] });
    request.flush(daycareOf({ pairs: [pairOf('breeding')] }));
    await stable();
    expect(element.querySelector('[data-stage="breeding"]')).not.toBeNull();
    expect(play).toHaveBeenLastCalledWith('place');

    await click('[data-take-back]');
    http.expectOne(`${DAYCARE_URL}/pairs/10`).flush(daycareOf());
    await stable();
    await click('[data-choose]');
    chosen().triggerEventHandler('chosen', [1, 2]);
    await stable();
    http
      .expectOne(`${DAYCARE_URL}/pairs`)
      .flush({ code: 'COPY_WORKING' }, { status: 409, statusText: 'Conflict' });
    await settle();
    http.expectOne(DAYCARE_URL).flush(daycareOf());
    await stable();

    expect(error).toHaveBeenCalledWith('The couple could not be left');
  });

  it('closes the choice and opens the egg', async () => {
    const { element, click } = await setup({ pairs: [pairOf('ready')], slots: 2 });

    await click('[data-choose]');
    await click('app-choose-pair [data-close-x]');
    expect(element.querySelector('app-choose-pair')).toBeNull();

    await click('[data-open]');
    expect(element.querySelector('app-hatch-dialog')).not.toBeNull();
    await click('app-hatch-dialog [data-close-x]');
    expect(element.querySelector('app-hatch-dialog')).toBeNull();
  });

  it('asks again after a battle against a friend and on coming back to the tab', async () => {
    const { http, stable } = await setup();

    inside.set(true);
    await stable();
    http.expectNone(DAYCARE_URL);
    inside.set(false);
    await stable();
    http.expectOne(DAYCARE_URL).flush(daycareOf());
    await stable();

    document.dispatchEvent(new Event('visibilitychange'));
    await stable();
    http.expectOne(DAYCARE_URL).flush(daycareOf());
  });

  it('has no mystery egg without its upgrade', async () => {
    const { element } = await setup({ slots: 3 });

    expect(element.querySelector('[data-mystery]')).toBeNull();
    expect(element.querySelectorAll('[data-free]')).toHaveLength(3);
  });

  it.each([
    ['available', 0, 0, 'Available'],
    ['incubating', 1, 4, 'Incubating'],
    ['ready', 4, 4, 'Egg ready'],
    ['waiting', 0, 0, 'On Monday'],
    ['complete', 0, 0, 'Complete'],
  ] as const)('shows the mystery egg %s', async (stage, wins, needed, tag) => {
    const { element } = await setup({ mysteryEgg: { stage, wins, needed } });
    const card = element.querySelector<HTMLElement>(`[data-mystery="${stage}"]`)!;

    expect(card.querySelector('.pg-tag')!.textContent!.trim()).toBe(tag);
    expect(snapshotHtml(card)).toMatchSnapshot();
  });

  it('takes the mystery egg, and tells when it cannot', async () => {
    const available = { mysteryEgg: { stage: 'available' as const, wins: 0, needed: 0 } };
    const { element, http, click, stable, play } = await setup(available);
    const error = vi.spyOn(TestBed.inject(ToastService), 'error');

    await click('[data-mystery-take]');
    http
      .expectOne(`${DAYCARE_URL}/mystery-egg`)
      .flush({ code: 'NO_MYSTERY_EGG' }, { status: 409, statusText: 'Conflict' });
    await settle();
    http.expectOne(DAYCARE_URL).flush(daycareOf(available));
    await stable();
    expect(error).toHaveBeenCalledWith('The egg could not be taken');

    await click('[data-mystery-take]');
    http
      .expectOne(`${DAYCARE_URL}/mystery-egg`)
      .flush(daycareOf({ mysteryEgg: { stage: 'incubating', wins: 0, needed: 4 } }));
    await stable();
    expect(element.querySelector('[data-mystery="incubating"]')).not.toBeNull();
    expect(play).toHaveBeenLastCalledWith('place');
  });

  it('opens the ready mystery egg', async () => {
    const { element, click } = await setup({
      mysteryEgg: { stage: 'ready', wins: 4, needed: 4 },
    });

    await click('[data-mystery-open]');
    expect(element.querySelector('app-hatch-dialog')).not.toBeNull();
    await click('app-hatch-dialog [data-close-x]');
    expect(element.querySelector('app-hatch-dialog')).toBeNull();
  });
});
