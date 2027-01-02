import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { Gyms } from '../models/gym.model';
import { GYMS_URL, LEAGUE_URL } from '../services/gym.service';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { CALM_MOTION } from '../shared/reduced-motion';
import { PageClock } from '../shared/Standby/page-clock';
import { ToastService } from '../shared/Toast/toast.service';
import { GymStore } from '../store/gym.store';
import { copyOf } from '../testing/captures';
import {
  championsOf,
  gymsOf,
  hardGymsOf,
  LEADERS_BY_MEDAL,
  leagueLossOf,
  NEXT_RIVALS,
  routeOf,
  runOf,
} from '../testing/gyms';
import { snapshotHtml } from '../testing/html';
import { settle } from '../testing/inventory';
import { ASH_SESSION, storeSession } from '../testing/session';
import { LeagueComponent } from './league.component';

describe('LeagueComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  async function setup({
    gyms = championsOf(runOf({ wins: 2 })) as Gyms | null,
    phone = false,
    calm = false,
    loggedIn = true,
    hard = false,
    before = (_store: InstanceType<typeof GymStore>) => {},
  } = {}) {
    storeSession(loggedIn ? ASH_SESSION : null);
    /** The waits of the draw, one at a time */
    const waits: (() => void)[] = [];
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PHONE_SCREEN, useValue: () => phone },
        { provide: CALM_MOTION, useValue: () => calm },
        { provide: ActivatedRoute, useValue: routeOf(hard ? { difficulty: 'hard' } : {}) },
      ],
    });
    const clock = TestBed.inject(PageClock);
    vi.spyOn(clock, 'after').mockImplementation((_, run) => {
      waits.push(run);
      return () => waits.splice(waits.indexOf(run), 1);
    });
    const byUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const store = TestBed.inject(GymStore);
    const http = TestBed.inject(HttpTestingController);
    if (loggedIn && gyms) {
      const loading = store.load();
      http.expectOne(GYMS_URL).flush(gyms);
      await loading;
      before(store);
    }
    const fixture = TestBed.createComponent(LeagueComponent);
    const stable = async () => {
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();
    };
    await stable();
    const element = fixture.nativeElement as HTMLElement;
    const find = <T extends HTMLElement>(selector: string) => element.querySelector<T>(selector);
    const text = (selector: string) => find(selector)?.textContent?.replace(/\s+/g, ' ').trim();
    const press = async (selector: string) => {
      find(selector)!.click();
      await stable();
    };
    const tick = async () => {
      waits.shift()!();
      await stable();
    };
    const drawn = () => element.querySelectorAll('[data-drawn="true"]').length;
    const tags = () =>
      [...element.querySelectorAll('[data-rival]')].map(
        (rival) => rival.querySelector('[data-tag]')?.textContent?.trim() ?? '',
      );
    return {
      fixture,
      store,
      http,
      byUrl,
      waits,
      element,
      find,
      text,
      press,
      tick,
      drawn,
      tags,
      stable,
    };
  }

  it.each([false, true])(
    'shows how far the player is between battles (phone: %s)',
    async (phone) => {
      const { find, text, tags } = await setup({ phone });
      expect(tags()).toEqual(['Beaten', 'Beaten', 'Next', '', '']);
      expect(text('[data-subtitle]')).toContain('2 of 5 beaten');
      expect(text('[data-note]')).toBe('Your team has recovered.');
      expect(text('[data-battle]')).toBe('Next battle');
      expect(find('[data-battle]')!.getAttribute('href')).toBe('/battle?mode=league');
      expect(text('[data-rival="5"]')).toContain('Several types');
      expect(snapshotHtml(find('[data-rivals]')!)).toMatchSnapshot();
      expect(snapshotHtml(find('[data-foot]')!)).toMatchSnapshot();
    },
  );

  it('goes on with the battle left halfway', async () => {
    const { text } = await setup({ gyms: championsOf(runOf({ battle: true })) });
    expect(text('[data-note]')).toBe('Your battle against Lorelei is halfway.');
    expect(text('[data-battle]')).toBe('Continue battle');
  });

  it('does not say that a team that has not fought has recovered', async () => {
    const { text } = await setup({ gyms: championsOf(runOf()) });
    expect(text('[data-note]')).toBe('Your team is ready.');
  });

  it('brings the rivals out one by one, only once', async () => {
    const { text, tick, drawn, store, element } = await setup({
      gyms: championsOf(runOf()),
      before: (store) => store.drawAgain(),
    });
    expect(drawn()).toBe(0);
    expect(text('[data-rival="1"]')).toBe('?Drawing…Elite Four 1');
    expect(text('[data-rival="5"]')).toBe('?ChampionTo be drawn');
    await tick();
    expect(drawn()).toBe(1);
    expect(text('[data-rival="1"]')).toContain('Lorelei');
    expect(snapshotHtml(element.querySelector('[data-rivals]')!)).toMatchSnapshot();
    for (let left = 4; left; left--) {
      await tick();
    }
    expect(drawn()).toBe(5);
    expect(store.drawn()).toBe(true);
    await tick();
    expect(store.drawn()).toBe(false);
    expect(text('[data-battle]')).toBe('Next battle');
  });

  it('skips the draw with the button, and by leaving', async () => {
    const drawing = { gyms: championsOf(runOf()), phone: true };
    const first = await setup({ ...drawing, before: (store) => store.drawAgain() });
    expect(first.text('[data-rival="5"]')).toBe('? Final Champion');
    await first.press('[data-skip]');
    expect(first.waits).toHaveLength(0);
    expect(first.tags()).toEqual(['Next', '', '', '', '']);

    first.store.drawAgain();
    await first.stable();
    expect(first.drawn()).toBe(0);
    first.fixture.destroy();
    expect(first.store.drawn()).toBe(false);
  });

  it('has no draw to see with less motion', async () => {
    const { find, waits } = await setup({
      gyms: championsOf(runOf()),
      calm: true,
      before: (store) => store.drawAgain(),
    });
    expect(waits).toHaveLength(0);
    expect(find('[data-battle]')).not.toBeNull();
  });

  it('tells who won and draws again with the same team', async () => {
    const { find, text, tags, press, drawn } = await setup({
      before: (store) => store.leagueEnded(leagueLossOf(3)),
    });
    expect(tags()).toEqual(['Beaten', 'Beaten', 'Beat you', '', '']);
    expect(text('[data-subtitle]')).toBe('SIDNEY beat you.');
    expect(text('[data-foot]')).toContain('Battle lost!');
    expect(find('[data-testid="back"]')).toBeNull();
    expect(text('[data-testid="screen-heading"]')).toBe('Elite Four and Champion');

    await press('[data-redraw]');
    expect(drawn()).toBe(0);
    await press('[data-skip]');
    expect(text('[data-rival="1"]')).toContain('Will');
    expect(text('[data-subtitle]')).toContain('0 of 5 beaten');
  });

  const busy = { id: 2, pokemonId: 2, nickname: 'Ivy', level: 60 };
  it.each([
    ['COPY_GONE', {}, 'is no longer yours', null],
    ['COPY_WORKING', { working: true }, 'Ivy is working on the farm.', '/idle/farm'],
    ['COPY_WORKING', { working: true, atDaycare: true }, 'Ivy is at the Daycare.', '/idle/daycare'],
    ['COPY_RESERVED', { reserved: true }, 'Ivy is waiting for a friend', null],
    ['ITEM_REPEATED', { heldItem: 'leftovers' }, 'Venus and Ivy hold the same item', '/box'],
  ] as const)('says why the next battle cannot start: %s', async (blocked, copy, told, link) => {
    const team = [
      copyOf({ id: 1, nickname: 'Venus', heldItem: 'leftovers' }),
      copyOf({ ...busy, ...copy }),
    ];
    const { find, text } = await setup({ gyms: championsOf(runOf({ blocked, team })) });
    expect(text('[data-problem]')).toContain(told);
    expect(find('[data-battle]')).toBeNull();
    expect(find('[data-fix]')?.getAttribute('href') ?? null).toBe(link);
    expect(!!find('[data-blocked]')).toBe(link === null);
  });

  it('asks before leaving the league, and then leads to choose another team', async () => {
    const { find, text, press, http, byUrl, stable } = await setup();
    await press('[data-leave-league]');
    expect(text('#confirm-dialog-message')).toContain('You lose your progress (2 of 5 beaten)');
    await press('[data-confirm]');
    http
      .match(LEAGUE_URL)
      .forEach((request) => request.flush('boom', { status: 500, statusText: 'Error' }));
    await stable();
    expect(TestBed.inject(ToastService).toasts()).toHaveLength(1);
    expect(find('[data-battle]')).not.toBeNull();

    await press('[data-leave-league]');
    await press('[data-confirm]');
    http.expectOne(LEAGUE_URL).flush({ berries: [] });
    await stable();
    expect(byUrl).toHaveBeenCalledWith('/leaders/league/team', { replaceUrl: true });
  });

  it('says that the battle halfway is lost too', async () => {
    const { text, press, http, stable } = await setup({
      gyms: championsOf(runOf({ battle: true })),
    });
    await press('[data-leave-league]');
    expect(text('#confirm-dialog-message')).toContain('the battle left halfway');
    await press('[data-confirm]');
    http.expectOne(LEAGUE_URL).flush({ berries: [] });
    await stable();
  });

  it.each([
    [gymsOf('brock'), '/leaders'],
    [championsOf(), '/leaders/league/team'],
  ])('leads elsewhere when the player is not in it', async (gyms, page) => {
    const { byUrl } = await setup({ gyms });
    expect(byUrl).toHaveBeenCalledWith(page, { replaceUrl: true });
  });

  it('asks a visitor to log in', async () => {
    const { find } = await setup({ loggedIn: false });
    expect(find('[data-guest]')).not.toBeNull();
  });

  it('tries again when it could not be loaded', async () => {
    const { find, http, press, stable } = await setup({ gyms: null });
    http.expectOne(GYMS_URL).flush('boom', { status: 500, statusText: 'Error' });
    await stable();
    await press('[data-retry]');
    http.expectOne(GYMS_URL).flush(championsOf(runOf()));
    await stable();
    expect(find('[data-battle]')).not.toBeNull();
  });

  it('plays the hard one apart from the normal one, and says it is hard', async () => {
    const run = runOf({ rivals: NEXT_RIVALS, wins: 1 });
    const gyms = hardGymsOf(LEADERS_BY_MEDAL, run);
    gyms.normal = championsOf(runOf({ wins: 3 })).normal;
    const { store, http, find, text, press } = await setup({ gyms, hard: true });

    expect(text('[data-testid="screen-heading"]')).toContain('Hard');
    expect(text('[data-subtitle]')).toContain('1 of 5 beaten');
    expect(find('[data-battle]')!.getAttribute('href')).toBe('/battle?mode=league&difficulty=hard');
    expect(find('[data-testid="back"]')!.getAttribute('href')).toBe('/leaders?difficulty=hard');

    store.leagueEnded({ ...leagueLossOf(2), difficulty: 'hard' });
    TestBed.tick();
    expect(text('[data-subtitle]')).toContain('AGATHA beat you');
    expect(store.loss()).toBeNull();
    expect(find('a[data-leaders]')!.getAttribute('href')).toBe('/leaders?difficulty=hard');
    await press('[data-redraw]');
    expect(store.drawn('hard')).toBe(true);
    expect(store.drawn()).toBe(false);
    await press('[data-skip]');

    await press('[data-leave-league]');
    find('[data-confirm]')!.click();
    http.expectOne(`${LEAGUE_URL}?difficulty=hard`).flush({ berries: [] });
    await settle();
    expect(store.league('hard')!.run).toBeNull();
    expect(store.league()!.run!.wins).toBe(3);
  });

  it('leads out of the hard one while it is closed', async () => {
    const { byUrl } = await setup({ gyms: championsOf(runOf()), hard: true });
    expect(byUrl).toHaveBeenCalledWith('/leaders?difficulty=hard', { replaceUrl: true });
  });
});
