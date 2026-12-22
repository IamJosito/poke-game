import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TesterSet } from '../../models/admin.model';
import { TESTER_URL } from '../../services/admin.service';
import { AUTH_URL } from '../../services/auth.service';
import { CAPTURES_URL } from '../../services/capture.service';
import { FIRST_GENERATION_URL } from '../../services/pokemon.service';
import { ToastService } from '../../shared/Toast/toast.service';
import { snapshotHtml } from '../../testing/html';
import { pokemonListResponse } from '../../testing/pokemon';
import { ASH_SESSION, storeSession } from '../../testing/session';
import { testerSet } from '../../testing/tester-sets';
import { TesterSetsComponent } from './tester-sets';

const SETS_URL = `${TESTER_URL}/sets`;
const NOW = '2026-12-13T12:00:00Z';
const SESSION = { ...ASH_SESSION, user: { ...ASH_SESSION.user, role: 'TESTER' as const } };

describe('TesterSetsComponent', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.parse(NOW));
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  async function setup(sets: TesterSet[] | 'fail' = [testerSet()]) {
    storeSession(SESSION);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(TesterSetsComponent);
    const element = fixture.nativeElement as HTMLElement;
    /** Answers what the stores ask for on their own, which the tests do not look at */
    const tick = async (ms = 0) => {
      await vi.advanceTimersByTimeAsync(ms);
      http.match(`${AUTH_URL}/me`).forEach((request) => request.flush(SESSION.user));
      http.match(CAPTURES_URL).forEach((request) => request.flush({ captures: [] }));
      http.match('/api/wallet').forEach((request) => request.flush({}));
      fixture.detectChanges();
    };
    const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
      element.querySelector<T>(selector)!;
    const click = async (selector: string) => {
      find(selector).click();
      await tick();
    };
    const answer = async (found: TesterSet[], now = NOW) => {
      http.expectOne(SETS_URL).flush({ now, sets: found });
      await tick();
    };
    await tick();
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse('bulbasaur'));
    if (sets === 'fail') {
      http.expectOne(SETS_URL).flush('boom', { status: 500, statusText: 'Error' });
      await tick();
    } else {
      await answer(sets);
    }
    const lastToast = () => TestBed.inject(ToastService).toasts().at(-1);
    return { element, http, find, click, tick, answer, lastToast };
  }

  it('shows the sets as cards', async () => {
    const { element } = await setup([
      testerSet(),
      testerSet({ id: 5, name: 'Event', limit: { uses: 20, reset: 'DATES' }, usesLeft: 0 }),
    ]);

    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('says there are none', async () => {
    const { element } = await setup([]);

    expect(element.querySelector('[data-no-sets]')).not.toBeNull();
  });

  it('asks again when they could not be loaded', async () => {
    const { element, click, answer } = await setup('fail');

    await click('[data-load-error] button');
    await answer([testerSet()]);

    expect(element.querySelector('[data-set="4"]')).not.toBeNull();
  });

  it('applies a set, which takes a use away, and tells how it went', async () => {
    const { element, http, find, click, tick, lastToast } = await setup();
    const apply = async (applied: number, usesLeft: number) => {
      await click('[data-use]');
      const request = http.expectOne(`${SETS_URL}/4/apply`);
      expect(request.request.method).toBe('POST');
      request.flush({
        now: NOW,
        set: testerSet({ usesLeft }),
        resources: [{ itemId: 'poke-ball', quantity: 30, applied }],
      });
      await tick();
    };
    const share = () => element.querySelector('[data-share]')!.getAttribute('data-share');

    await apply(30, 2);
    expect(lastToast()?.message).toContain('applied to your account');
    expect(share()).toBe('67');
    expect(find('[data-uses]').textContent).toContain('2');
    await apply(5, 1);
    expect(lastToast()?.message).toContain('5/30');
    await apply(0, 0);
    expect(lastToast()?.message).toContain('Nothing changed on the account of ash');
    expect(find<HTMLButtonElement>('[data-use]').disabled).toBe(true);
  });

  it.each([
    ['2026-12-16T12:00:00Z', '3 d'],
    ['2026-12-13T17:00:00Z', '5 h'],
    ['2026-12-13T12:30:00Z', '30 min'],
  ])('says when the uses come back (%s)', async (resetsAt, time) => {
    const { find } = await setup([testerSet({ resetsAt, usesLeft: 0 })]);

    expect(find('[data-uses]').textContent?.trim()).toBe(`No uses left. Back in ${time}.`);
  });

  it('asks for the list again only when a period ends', async () => {
    const { element, http, tick, answer } = await setup([
      testerSet({ resetsAt: '2026-12-13T12:00:10Z', usesLeft: 0 }),
    ]);

    await tick(9000);
    http.expectNone(SETS_URL);
    await tick(1000);
    await answer([testerSet()], '2026-12-13T12:00:10Z');

    expect(element.querySelector('[data-share]')!.getAttribute('data-share')).toBe('100');
  });

  it('waits no longer than a timer can, and not at all for what has no end', async () => {
    const { http, tick } = await setup([
      testerSet({ resetsAt: '2027-12-13T00:00:00Z' }),
      testerSet({ id: 5, periodStartedAt: null, resetsAt: null }),
    ]);

    await tick(2_147_483_647);

    http.expectNone(SETS_URL);
  });

  it('says why a set was refused, and asks for the list again', async () => {
    const { http, find, click, tick, answer, lastToast } = await setup();

    await click('[data-use]');
    http
      .expectOne(`${SETS_URL}/4/apply`)
      .flush({ code: 'NO_USES' }, { status: 409, statusText: 'Conflict' });
    await tick();
    await answer([testerSet({ usesLeft: 0 })]);

    expect(lastToast()).toMatchObject({ ok: false });
    expect(lastToast()?.message).toContain('no uses left');
    expect(find<HTMLButtonElement>('[data-use]').disabled).toBe(true);
  });

  it('takes away a set that is gone', async () => {
    const { element, http, click, tick, answer, lastToast } = await setup();

    await click('[data-use]');
    http
      .expectOne(`${SETS_URL}/4/apply`)
      .flush({ code: 'SET_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    await tick();
    await answer([]);

    expect(element.querySelector('[data-set]')).toBeNull();
    expect(lastToast()?.message).toBe('That batch is gone.');
  });

  it('refreshes the user when they are not a tester any more', async () => {
    const { http, click, tick } = await setup();

    await click('[data-use]');
    http
      .expectOne(`${SETS_URL}/4/apply`)
      .flush({ code: 'NOT_TESTER' }, { status: 403, statusText: 'Forbidden' });
    await vi.advanceTimersByTimeAsync(0);

    expect(http.match(`${AUTH_URL}/me`)).toHaveLength(1);
  });
});
