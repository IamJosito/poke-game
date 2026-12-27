import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { Battle, BattleOutcome, TurnResponse } from '../models/battle.model';
import { LeagueEnd } from '../models/gym.model';
import { ALL_POKEMON_URL, BATTLES_URL } from '../services/battle.service';
import { GYMS_URL } from '../services/gym.service';
import { AUTH_URL } from '../services/auth.service';
import { CONFETTI } from '../shared/Feedback/effects-tokens';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { CALM_MOTION, NO_MOTION } from '../shared/reduced-motion';
import { SoundService } from '../sound/sound.service';
import { GymStore } from '../store/gym.store';
import { battleOf, memberOf } from '../testing/battle';
import { finishAnimations } from '../testing/game-speed';
import {
  championsOf,
  hardGymsOf,
  LEADERS_BY_MEDAL,
  leagueLossOf,
  leagueWinOf,
  LEAGUE_RIVALS,
  NEXT_RIVALS,
  rewardOf,
  runOf,
} from '../testing/gyms';
import { snapshotHtml } from '../testing/html';
import { fakeImages } from '../testing/image';
import { pokemonListResponse } from '../testing/pokemon';
import { ASH_SESSION, storeSession } from '../testing/session';
import { BattleComponent } from './battle.component';
import { BattleDirector } from './battle-director';
import { LEAGUE_GAINED_KEY, ONGOING_KEY } from './ongoing-battle';

const BATTLE = battleOf({
  mode: 'league',
  trainer: 'ELITE_FOUR',
  difficulty: 'BOSS',
  league: { rival: 'lorelei', region: 'kanto', type: 'ice', number: 1, champion: false },
  streak: 0,
});

/** The battle over, with the last one of whoever lost fainted */
function over(outcome: BattleOutcome, battle = BATTLE): Battle {
  const fainted = (hp: number) => memberOf({ pokemonId: 74, level: 11, hp, maxHp: 30, moves: [] });
  return {
    ...battle,
    version: 2,
    phase: 'ENDED',
    outcome,
    rival: {
      active: 1,
      members: [
        fainted(0),
        fainted(outcome === 'WON' ? 0 : 12),
        fainted(outcome === 'WON' ? 0 : 30),
      ],
    },
  };
}

function wonWith(league: LeagueEnd, more: Partial<TurnResponse> = {}): TurnResponse {
  const { money, reputation } = league.reward!;
  return {
    events: [{ type: 'rewards', reputation, money }],
    battle: over('WON'),
    wallet: { pokedollars: 5000, shinyTokens: 0 },
    reputation: { level: 1, points: 40, next: 100 },
    league,
    ...more,
  };
}

describe('BattleComponent in the league', () => {
  // As in the rest of the specs of the battle: the pauses add up to seconds
  beforeEach(() => {
    const later = globalThis.setTimeout;
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((done: () => void) =>
      later(done)) as typeof setTimeout);
    vi.spyOn(window, 'getComputedStyle').mockImplementation(
      (element) => (element as HTMLElement).style,
    );
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  async function until(fixture: ComponentFixture<BattleComponent>, done: () => boolean) {
    await finishAnimations(
      (async () => {
        for (let tries = 0; !done() && tries < 2000; tries++) {
          await new Promise((resolve) => setTimeout(resolve));
        }
      })(),
    );
    expect(done()).toBe(true);
    fixture.detectChanges();
  }

  async function open({
    phone = false,
    resumed = false,
    refused = '',
    battle = BATTLE,
    known = true,
  } = {}) {
    storeSession(ASH_SESSION);
    if (resumed) {
      sessionStorage.setItem(ONGOING_KEY, JSON.stringify({ mode: 'league', gained: 0 }));
    }
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        fakeImages({ cached: true }).provider,
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap({
                mode: 'league',
                ...(battle.gymDifficulty === 'hard' ? { difficulty: 'hard' } : {}),
              }),
            },
          },
        },
        { provide: CALM_MOTION, useValue: () => true },
        { provide: NO_MOTION, useValue: () => true },
        { provide: PHONE_SCREEN, useValue: () => phone },
        { provide: CONFETTI, useValue: { fire: vi.fn(), clear: vi.fn(), textShape: vi.fn() } },
      ],
    });
    const gyms = TestBed.inject(GymStore);
    const hard = battle.gymDifficulty === 'hard';
    const run = runOf({ wins: (battle.league?.number ?? 1) - 1 });
    const league = hard ? hardGymsOf(LEADERS_BY_MEDAL, run) : championsOf(run);
    // After a reload, or by its address, nobody has asked for it before the battle does
    if (known) {
      void gyms.load();
      TestBed.inject(HttpTestingController).expectOne(GYMS_URL).flush(league);
      await Promise.resolve();
    }
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const music = vi.spyOn(TestBed.inject(SoundService), 'holdMusic');
    const fixture = TestBed.createComponent(BattleComponent);
    const element = fixture.nativeElement as HTMLElement;
    document.body.append(element);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    const start = http.expectOne(resumed ? `${BATTLES_URL}/current?mode=league` : BATTLES_URL);
    http.expectOne(ALL_POKEMON_URL).flush(pokemonListResponse('bulbasaur', 'ivysaur'));
    if (refused) {
      start.flush({ error: 'no', code: refused }, { status: 409, statusText: 'No' });
    } else {
      start.flush(battle);
    }
    if (!known && !refused) {
      await Promise.resolve();
      await Promise.resolve();
      http.expectOne(GYMS_URL).flush(league);
    }
    const director = fixture.debugElement.injector.get(BattleDirector);
    const find = <T extends HTMLElement>(selector: string) => element.querySelector<T>(selector);
    const text = (selector: string) => find(selector)?.textContent?.replace(/\s+/g, ' ').trim();
    /** Plays one turn, which ends the battle with that answer */
    const end = async (answer: TurnResponse) => {
      void fixture.componentInstance['act']({ type: 'move', move: 'scratch' });
      http.expectOne(`${BATTLES_URL}/7/turn`).flush(answer);
      await until(fixture, () => director.menu() === 'over' && !director.busy());
    };
    return { fixture, http, element, director, find, text, start, navigate, music, end, gyms };
  }

  async function fighting(options: Parameters<typeof open>[0] = {}) {
    const screen = await open(options);
    if (!options.resumed) {
      await until(screen.fixture, () => screen.director.waiting());
      screen.director.proceed();
    }
    await until(screen.fixture, () => !screen.director.busy());
    return screen;
  }

  const CHAMPION: Battle = {
    ...BATTLE,
    trainer: 'CHAMPION',
    league: { rival: 'cynthia', region: 'sinnoh', type: null, number: 5, champion: true },
  };

  it('introduces one of the Elite Four in the league', async () => {
    const { fixture, start, find, text, director, music, gyms } = await open();
    expect(start.request.body).toEqual({ mode: 'league' });
    await until(fixture, () => director.waiting());

    expect(text('[data-trainer-name]')).toBe('LORELEI');
    expect(text('[data-trainer-detail]')).toBe('Elite Four');
    expect(director.message()).toBe('LORELEI of the Elite Four wants to battle!');
    expect(find('.pg-liga')).not.toBeNull();
    expect(text('.pg-gh')).toContain('Against LORELEI · Elite Four · 1 of 5');
    expect(music).toHaveBeenCalledWith('leader');
    expect(gyms.league()!.run!.battle).toBe(true);
  });

  it('introduces the Champion, who has no type of their own', async () => {
    const { fixture, text, find, director } = await open({ battle: CHAMPION, phone: true });
    await until(fixture, () => director.waiting());
    expect(text('[data-trainer-name]')).toBe('CYNTHIA');
    expect(text('[data-trainer-detail]')).toBe('Champion');
    expect(find('app-trainer-intro .pg-type')).toBeNull();
    expect(text('.pg-gh')).toContain('Cynthia · 5 of 5');
  });

  it('goes on with a battle left in another session, with the experience won in it', async () => {
    localStorage.setItem(LEAGUE_GAINED_KEY, JSON.stringify({ id: 7, gained: 120 }));
    const { fixture, director, find, text, end } = await open({
      battle: { ...BATTLE, version: 4, turn: 3 },
    });
    await until(fixture, () => !director.busy() && director.menu() === 'main');
    expect(find('app-trainer-intro')).toBeNull();
    await end(wonWith(leagueWinOf()));
    expect(text('[data-cell="experience"]')).toBe('Experience+120');
  });

  it('leaves the battle as it is, without giving it up', async () => {
    const { fixture, http, find, text } = await fighting();
    const leaving = fixture.componentInstance.canLeave();
    fixture.detectChanges();
    expect(text('#leave-battle-text')).toContain('you can go on later');
    find('[data-pause]')!.click();
    expect(await leaving).toBe(true);
    http.expectNone(`${BATTLES_URL}/7`);
    expect(sessionStorage.getItem(ONGOING_KEY)).toBeNull();
  });

  it('gives it up as a defeat', async () => {
    const { fixture, http, find, gyms } = await fighting();
    const leaving = fixture.componentInstance.canLeave();
    fixture.detectChanges();
    find('[data-leave]')!.click();
    http.expectOne(`${BATTLES_URL}/7`).flush({ berries: [], league: leagueLossOf(1) });
    expect(await leaving).toBe(true);
    expect(gyms.loss()).toEqual({ rivals: LEAGUE_RIVALS, by: 0 });
    expect(gyms.league()!.run!.rivals).toEqual(NEXT_RIVALS);
  });

  it('pays a win and goes on to the next one', async () => {
    const { element, find, text, end, gyms } = await fighting();
    await end(wonWith(leagueWinOf()));

    expect(text('[data-result-title]')).toBe('You beat LORELEI!');
    expect(text('[data-result-text]')).toBe('1 of 5 beaten. Your team recovers.');
    expect(
      [...element.querySelectorAll('[data-cell]')].map((cell) => cell.getAttribute('data-cell')),
    ).toEqual(['experience', 'money']);
    expect(find('[data-next]')!.getAttribute('href')).toBe('/leaders/league');
    expect(find('[data-leaders]')).toBeNull();
    expect(gyms.league()!.run!.wins).toBe(1);
  });

  it.each([false, true])(
    'takes the team into the Hall of Fame after the Champion (phone: %s)',
    async (phone) => {
      const { element, find, text, end, http, gyms } = await fighting({ battle: CHAMPION, phone });
      await end({
        ...wonWith(
          leagueWinOf({
            number: 5,
            champion: true,
            reward: rewardOf({ money: 15000, reputation: 300 }),
            hallOfFame: {
              enteredAt: '2026-12-27T00:00:00Z',
              rivals: LEAGUE_RIVALS,
              team: [
                { pokemonId: 1, level: 62, shiny: false },
                { pokemonId: 4, level: 60, shiny: true },
              ],
            },
          }),
        ),
        battle: over('WON', CHAMPION),
      });

      expect(text('.pg-gh')).toContain('Hall of FameLeague in normal mode');
      expect(text('[data-stamp]')).toBe('You are the Champion!');
      expect(text('[data-result-title]')).toBe('You beat CYNTHIA!');
      expect(text('[data-cell="reputation"]')).toBe('Reputation+300');
      expect(text('[data-cell="prize"]')).toBe('PrizeRock Gem');
      expect(find('[data-card]')!.getAttribute('href')).toBe('/card');
      expect(find('[data-leaders]')!.getAttribute('href')).toBe('/leaders');
      expect(gyms.league()).toMatchObject({ run: null, beaten: 1 });
      // The trainer card has it with no reload
      expect(http.match(`${AUTH_URL}/me`).length).toBeGreaterThan(0);
      expect(snapshotHtml(element.querySelector('[data-hall]')!)).toMatchSnapshot();
    },
  );

  it.each([
    ['from its page', {}],
    ['reloaded', { resumed: true, known: false }],
    ['opened by its address', { known: false }],
  ])('leads to who has won after a defeat, %s', async (_, options) => {
    const { fixture, find, navigate, http, gyms, director } = await fighting(options);
    void fixture.componentInstance['act']({ type: 'move', move: 'scratch' });
    http.expectOne(`${BATTLES_URL}/7/turn`).flush({
      events: [],
      battle: over('LOST'),
      wallet: { pokedollars: 0, shinyTokens: 0 },
      reputation: { level: 1, points: 0, next: 100 },
      league: leagueLossOf(1),
    });
    await until(fixture, () => navigate.mock.calls.length > 0);
    expect(navigate).toHaveBeenCalledWith('/leaders/league');
    expect(find('app-gym-result')).toBeNull();
    expect(director.message()).toBe('You are out of Pokémon…');
    expect(gyms.loss()).toEqual({ rivals: LEAGUE_RIVALS, by: 0 });
  });

  it.each(['NO_RUN', 'COPY_GONE', 'COPY_WORKING', 'ITEM_REPEATED'])(
    'leads to the page of the league when it cannot start: %s',
    async (refused) => {
      const { fixture, navigate } = await open({ refused });
      await until(fixture, () => navigate.mock.calls.length > 0);
      expect(navigate).toHaveBeenCalledWith('/leaders/league', { replaceUrl: true });
    },
  );

  it('goes back to the league when the battle reloaded is no longer there', async () => {
    const { fixture, navigate } = await open({ resumed: true, known: false, refused: 'NO_BATTLE' });
    await until(fixture, () => navigate.mock.calls.length > 0);
    expect(navigate).toHaveBeenCalledWith('/leaders/league');
  });

  describe('in hard', () => {
    const HARD: Battle = { ...BATTLE, gymDifficulty: 'hard' };

    it.each([true, false])('is fought and lost apart (known: %s)', async (known) => {
      const { fixture, http, start, navigate, gyms, text } = await fighting({
        battle: HARD,
        known,
      });
      expect(start.request.body).toEqual({ mode: 'league', difficulty: 'hard' });
      expect(text('.pg-gh')).toContain('Elite Four · 1 of 5 · Hard');
      expect(gyms.league('hard')!.run).not.toBeNull();
      void fixture.componentInstance['act']({ type: 'move', move: 'scratch' });
      http.expectOne(`${BATTLES_URL}/7/turn`).flush({
        events: [],
        battle: over('LOST', HARD),
        wallet: { pokedollars: 0, shinyTokens: 0 },
        reputation: { level: 1, points: 0, next: 100 },
        league: { ...leagueLossOf(1), difficulty: 'hard' },
      });
      await until(fixture, () => navigate.mock.calls.length > 0);
      expect(navigate).toHaveBeenCalledWith('/leaders/league?difficulty=hard');
      expect(gyms.loss('hard')).toEqual({ rivals: LEAGUE_RIVALS, by: 0 });
      expect(gyms.loss()).toBeNull();
    });

    it('keeps the experience of one left halfway in each league', async () => {
      localStorage.setItem(LEAGUE_GAINED_KEY, JSON.stringify({ id: 3, gained: 50 }));
      localStorage.setItem(`${LEAGUE_GAINED_KEY}.hard`, JSON.stringify({ id: 7, gained: 120 }));
      const { fixture, director, text, find, end } = await open({
        battle: { ...HARD, version: 4, turn: 3 },
      });
      await until(fixture, () => !director.busy() && director.menu() === 'main');
      await end({ ...wonWith(leagueWinOf({ difficulty: 'hard' })), battle: over('WON', HARD) });
      expect(text('[data-cell="experience"]')).toBe('Experience+120');
      expect(find('[data-next]')!.getAttribute('href')).toBe('/leaders/league?difficulty=hard');
      expect(localStorage.getItem(LEAGUE_GAINED_KEY)).toContain('50');
    });

    it('says which Hall of Fame it is', async () => {
      const battle: Battle = { ...CHAMPION, gymDifficulty: 'hard' };
      const { find, text, end } = await fighting({ battle });
      const end5 = leagueWinOf({
        number: 5,
        champion: true,
        difficulty: 'hard',
        hallOfFame: {
          enteredAt: '2026-12-27T00:00:00Z',
          rivals: LEAGUE_RIVALS,
          team: [{ pokemonId: 1, level: 62, shiny: false }],
        },
      });
      await end({ ...wonWith(end5), battle: over('WON', battle) });
      expect(text('.pg-gh')).toContain('League in hard mode');
      expect(text('.pg-gh')).not.toContain('·');
      expect(find('[data-card]')!.getAttribute('href')).toBe('/card?difficulty=hard');
    });
  });
});
