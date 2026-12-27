import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { LeagueRun } from '../models/gym.model';
import { GYMS_URL, LEAGUE_URL } from '../services/gym.service';
import { MEDALS_WON } from '../services/medals';
import { SessionStorageService } from '../services/session-storage.service';
import {
  championsOf,
  gymsOf,
  gymWinOf,
  hardGymsOf,
  LEADERS_BY_MEDAL,
  LEAGUE_RIVALS,
  leagueLossOf,
  leagueWinOf,
  NEXT_RIVALS,
  runOf,
} from '../testing/gyms';
import { ASH_SESSION, storeSession } from '../testing/session';
import { GymStore } from './gym.store';

describe('GymStore', () => {
  afterEach(() => localStorage.clear());

  function setup(loggedIn = true) {
    storeSession(loggedIn ? ASH_SESSION : null);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const store = TestBed.inject(GymStore);
    TestBed.tick();
    return { store, http: TestBed.inject(HttpTestingController), won: TestBed.inject(MEDALS_WON) };
  }

  it('loads the leaders and counts the medals for the rest of the game', async () => {
    const { store, http, won } = setup();
    expect(won()).toBe(0);
    const loading = store.load();
    http.expectOne(GYMS_URL).flush(gymsOf('brock', 'roark', 'misty'));
    await loading;

    expect(store.medals()).toEqual([1, 2]);
    expect(won()).toBe(2);
    expect(store.find('misty')!.tier.medal).toBe(2);
    expect(store.find('nobody')).toBeNull();
  });

  it('asks for nothing without an account', async () => {
    const { store, http } = setup(false);
    await store.load();
    http.expectNone(GYMS_URL);
  });

  it('keeps what it knew when it cannot be asked for again', async () => {
    const { store, http, won } = setup();
    const first = store.load();
    http.expectOne(GYMS_URL).flush(gymsOf('brock'));
    await first;
    const second = store.load();
    expect(won()).toBe(1);
    http.expectOne(GYMS_URL).flush('boom', { status: 500, statusText: 'Error' });
    await second;

    expect(store.failed()).toBe(true);
    expect(won()).toBe(1);
  });

  it('notes down a win at once, which an answer that left before does not take back', async () => {
    const { store, http, won } = setup();
    const first = store.load();
    http.expectOne(GYMS_URL).flush(gymsOf());
    await first;
    const late = store.load();
    const answer = http.expectOne(GYMS_URL);
    store.see('brock');
    store.won('brock', gymWinOf());
    expect(store.seen()).toBeNull();
    answer.flush(gymsOf());
    await late;

    expect(won()).toBe(1);
    expect(store.find('brock')!.leader.beaten).toBe(true);
    expect(store.tiers().map(({ open }) => open)).toEqual([true, true, ...Array(6).fill(false)]);
    expect(store.tiers()[0].won).toBe(true);

    store.won('roark', gymWinOf({ medal: null, opened: null }));
    expect(store.medals()).toEqual([1]);
    expect(store.find('roark')!.leader.beaten).toBe(true);
  });

  it('leaves the hard mode as it was after a win or a change of the league', async () => {
    const { store, http } = setup();
    const loading = store.load();
    const gyms = championsOf(runOf());
    http.expectOne(GYMS_URL).flush(gyms);
    await loading;

    store.won('roark', gymWinOf({ medal: null, opened: null }));
    store.leagueFighting();

    expect(store.league()!.run!.battle).toBe(true);
    expect(store.gyms()!.hard).toEqual(gyms.hard);
  });

  it('remembers that the eight medals are complete until it has been told', () => {
    const { store } = setup();
    store.won('giovanni', gymWinOf({ medal: 8, opened: null, allMedals: true }));
    store.won('giovanni', gymWinOf({ firstWin: false, medal: null, opened: null }));
    expect(store.allMedals()).toBe(true);
    store.medalsTold();
    expect(store.allMedals()).toBe(false);
  });

  it('remembers the last team of each account', () => {
    const { store } = setup();
    expect(store.team()).toEqual([]);
    store.keepTeam([3, 1]);
    expect(store.team()).toEqual([3, 1]);

    const user = { ...ASH_SESSION.user, id: 99 };
    TestBed.inject(SessionStorageService).save({ ...ASH_SESSION, token: 'other', user });
    expect(store.team()).toEqual([]);
    store.keepTeam([7]);
    localStorage.setItem('pokegame.gymTeam.99', '{broken');
    expect(store.team()).toEqual([]);
  });

  it('forgets the medals of who logs out', async () => {
    const { store, http, won } = setup();
    const loading = store.load();
    http.expectOne(GYMS_URL).flush(gymsOf('brock'));
    await loading;
    TestBed.inject(SessionStorageService).clear();
    TestBed.tick();
    expect(won()).toBe(0);
  });

  async function inLeague(run: LeagueRun | null = runOf()) {
    const context = setup();
    const loading = context.store.load();
    context.http.expectOne(GYMS_URL).flush(championsOf(run));
    await loading;
    return context;
  }

  it('enters the league, whose draw is still to be seen', async () => {
    const { store, http } = await inLeague(null);
    const entering = store.enterLeague([5, 3]);
    const request = http.expectOne(LEAGUE_URL);
    expect(request.request.body).toEqual({ team: [5, 3] });
    request.flush(runOf());

    expect(await entering).toBeNull();
    expect(store.league()!.run!.rivals).toEqual(LEAGUE_RIVALS);
    expect(store.drawn()).toBe(true);
    store.drawSeen();
    expect(store.drawn()).toBe(false);
  });

  it('says why the league could not be entered', async () => {
    const { store, http } = await inLeague(null);
    const refused = store.enterLeague([5]);
    http
      .expectOne(LEAGUE_URL)
      .flush({ error: 'no', code: 'COPY_WORKING' }, { status: 409, statusText: 'Conflict' });
    expect(await refused).toBe('COPY_WORKING');
    const failed = store.enterLeague([5]);
    http.expectOne(LEAGUE_URL).flush('boom', { status: 500, statusText: 'Error' });
    expect(await failed).toBe('');
    expect(store.drawn()).toBe(false);
  });

  it('counts each battle won until the Champion, who ends the league', async () => {
    const { store } = await inLeague(runOf({ blocked: 'COPY_WORKING' }));
    store.leagueFighting();
    expect(store.league()!.run).toMatchObject({ battle: true, blocked: null });
    store.leagueEnded(leagueWinOf({ number: 1 }));
    expect(store.league()!.run).toMatchObject({ battle: false, wins: 1, rivals: LEAGUE_RIVALS });
    expect(store.loss()).toBeNull();

    store.leagueEnded(leagueWinOf({ number: 5, champion: true }));
    expect(store.league()).toMatchObject({ run: null, beaten: 1 });
  });

  it('keeps who won after a defeat until another draw is asked for', async () => {
    const { store } = await inLeague(runOf({ wins: 2, battle: true }));
    store.leagueEnded(leagueLossOf(3));

    expect(store.loss()).toEqual({ rivals: LEAGUE_RIVALS, by: 2 });
    expect(store.league()!.run).toMatchObject({ wins: 0, battle: false, rivals: NEXT_RIVALS });
    store.drawAgain();
    expect(store.loss()).toBeNull();
    expect(store.drawn()).toBe(true);
  });

  it('forgets the defeat and the draw to be seen once the next battle starts', async () => {
    const { store } = await inLeague(runOf({ battle: true }));
    store.leagueEnded(leagueLossOf(1));
    // Back to the battle from the defeat, without asking for another draw
    store.leagueFighting();
    store.leagueEnded(leagueWinOf({ number: 1 }));
    expect(store.loss()).toBeNull();
    expect(store.league()!.run).toMatchObject({ wins: 1, rivals: NEXT_RIVALS });

    store.drawAgain();
    store.leagueFighting();
    expect(store.drawn()).toBe(false);
  });

  it('leaves the league, also when the server had already left it', async () => {
    const { store, http } = await inLeague();
    const failed = store.leaveLeague();
    http.expectOne(LEAGUE_URL).flush('boom', { status: 500, statusText: 'Error' });
    expect(await failed).toBe(false);
    expect(store.league()!.run).not.toBeNull();

    const left = store.leaveLeague();
    http
      .expectOne(LEAGUE_URL)
      .flush({ error: 'no', code: 'NO_RUN' }, { status: 409, statusText: 'Conflict' });
    expect(await left).toBe(true);
    expect(store.league()!.run).toBeNull();
  });

  describe('with the two leagues', () => {
    async function both(gyms = hardGymsOf(['brock'], runOf())) {
      const context = setup();
      const loading = context.store.load();
      context.http.expectOne(GYMS_URL).flush(gyms);
      await loading;
      return context;
    }

    it('opens the hard one with the last medal of normal', async () => {
      const { store } = await both(gymsOf(...LEADERS_BY_MEDAL.slice(0, 7)));
      expect(store.hardOpen()).toBe(false);
      store.won('giovanni', gymWinOf({ medal: 8, opened: null, allMedals: true }));
      expect(store.hardOpen()).toBe(true);
      expect(store.tiers('hard').map(({ open }) => open)).toEqual([true, ...Array(7).fill(false)]);
      expect(store.hardMedals()).toEqual([]);
      expect(store.league()!.open).toBe(true);
      expect(store.league('hard')!.open).toBe(false);
    });

    it('notes a win of hard down with nothing of normal changed', async () => {
      const { store, won } = await both();
      const normal = store.gyms()!.normal;
      store.see('erika');
      store.see('misty', 'hard');
      store.won('misty', gymWinOf({ medal: 2, opened: 3, difficulty: 'hard' }));

      expect(store.hardMedals()).toEqual([1, 2]);
      expect(store.find('misty', 'hard')!.leader.beaten).toBe(true);
      expect(store.tiers('hard')[2].open).toBe(true);
      expect(store.hardOpen()).toBe(true);
      expect(store.seen('hard')).toBeNull();
      expect(store.gyms()!.normal).toEqual(normal);
      expect(store.seen()).toBe('erika');
      expect(won()).toBe(8);
    });

    it('does not tell again what the eight medals of normal open', async () => {
      const { store } = await both(hardGymsOf(LEADERS_BY_MEDAL.slice(0, 7)));
      store.won(
        'giovanni',
        gymWinOf({ medal: 8, opened: null, allMedals: true, difficulty: 'hard' }),
      );
      expect(store.allMedals()).toBe(false);
      expect(store.league('hard')!.open).toBe(true);
    });

    it('keeps the league, the draw and the defeat of each one', async () => {
      const { store, http } = await both();
      const normal = store.gyms()!.normal;
      store.leagueFighting('hard');
      store.leagueEnded({ ...leagueLossOf(1), difficulty: 'hard' });
      expect(store.loss('hard')).toEqual({ rivals: LEAGUE_RIVALS, by: 0 });
      expect(store.loss()).toBeNull();
      store.drawAgain('hard');
      expect([store.drawn('hard'), store.drawn()]).toEqual([true, false]);
      store.drawSeen();
      expect(store.drawn('hard')).toBe(true);
      expect(store.league('hard')!.run!.rivals).toEqual(NEXT_RIVALS);

      const entering = store.enterLeague([4]);
      http.expectOne(LEAGUE_URL).flush(runOf());
      await entering;
      const left = store.leaveLeague('hard');
      http.expectOne(`${LEAGUE_URL}?difficulty=hard`).flush({ berries: [] });
      expect(await left).toBe(true);
      expect(store.league('hard')!.run).toBeNull();
      expect(store.gyms()!.normal).toEqual({
        ...normal,
        league: { ...normal.league, run: runOf() },
      });
    });

    it('remembers a team for each one', () => {
      const { store } = setup();
      store.keepTeam([1, 2]);
      expect(store.team('hard')).toEqual([]);
      store.keepTeam([3], 'hard');
      expect(store.team()).toEqual([1, 2]);
      expect(store.team('hard')).toEqual([3]);
    });
  });
});
