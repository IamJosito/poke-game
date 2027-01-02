import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { Battle, BattleMember, BattleOutcome, TurnResponse } from '../models/battle.model';
import { GymWin } from '../models/gym.model';
import { ALL_POKEMON_URL, BATTLES_URL } from '../services/battle.service';
import { GYMS_URL } from '../services/gym.service';
import { CONFETTI } from '../shared/Feedback/effects-tokens';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { CALM_MOTION, NO_MOTION } from '../shared/reduced-motion';
import { SoundService } from '../sound/sound.service';
import { GymStore } from '../store/gym.store';
import { battleOf, memberOf, statsOf } from '../testing/battle';
import { finishAnimations } from '../testing/game-speed';
import { gymsOf, gymWinOf, rewardOf, weeklyOf } from '../testing/gyms';
import { snapshotHtml } from '../testing/html';
import { fakeImages } from '../testing/image';
import { pokemonListResponse } from '../testing/pokemon';
import { ASH_SESSION, storeSession } from '../testing/session';
import { BattleComponent } from './battle.component';
import { BattleDirector } from './battle-director';
import { StatsView } from './battle-view';
import { ONGOING_KEY } from './ongoing-battle';

const BATTLE = battleOf({
  mode: 'gym',
  trainer: 'GYM_LEADER',
  difficulty: 'BOSS',
  leader: 'brock',
  medal: 1,
  streak: 0,
});

const WEEKLY_BATTLE: Battle = { ...BATTLE, mode: 'weekly' };

/** With one that goes over level 50, so it fights at it, and one that does not */
const HARD_BATTLE: Battle = {
  ...BATTLE,
  gymDifficulty: 'hard',
  player: {
    active: 0,
    members: [
      memberOf({
        ...BATTLE.player.members[0],
        level: 50,
        realLevel: 62,
        experience: 90,
        experienceToNext: 10,
        hp: 80,
        maxHp: 120,
      }),
      memberOf({ pokemonId: 4, level: 34 }),
    ],
  },
};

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

function wonWith(gym: GymWin, more: Partial<TurnResponse> = {}): TurnResponse {
  const { money, reputation } = gym.reward;
  return {
    events: [{ type: 'rewards', reputation, money }],
    battle: over('WON'),
    wallet: { pokedollars: 5000, shinyTokens: 0 },
    reputation: { level: 1, points: 40, next: 100 },
    gym,
    ...more,
  };
}

describe('BattleComponent against a gym leader', () => {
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
    hard = false,
    weekly = false,
  } = {}) {
    storeSession(ASH_SESSION);
    if (resumed) {
      sessionStorage.setItem(
        hard ? `${ONGOING_KEY}.hard` : ONGOING_KEY,
        JSON.stringify({ mode: 'gym', leader: 'brock', gained: 0 }),
      );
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
              queryParamMap: convertToParamMap(
                weekly
                  ? { mode: 'weekly' }
                  : { mode: 'gym', leader: 'brock', ...(hard ? { difficulty: 'hard' } : {}) },
              ),
            },
          },
        },
        { provide: CALM_MOTION, useValue: () => true },
        { provide: NO_MOTION, useValue: () => true },
        { provide: PHONE_SCREEN, useValue: () => phone },
        { provide: CONFETTI, useValue: { fire: vi.fn(), clear: vi.fn(), textShape: vi.fn() } },
      ],
    });
    TestBed.inject(GymStore).keepTeam([5, 3]);
    TestBed.inject(GymStore).keepTeam([8, 9], 'hard');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const music = vi.spyOn(TestBed.inject(SoundService), 'holdMusic');
    const fixture = TestBed.createComponent(BattleComponent);
    const element = fixture.nativeElement as HTMLElement;
    document.body.append(element);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    const start = http.expectOne(
      resumed ? `${BATTLES_URL}/current?mode=gym${hard ? '&difficulty=hard' : ''}` : BATTLES_URL,
    );
    http.expectOne(ALL_POKEMON_URL).flush(pokemonListResponse('bulbasaur', 'ivysaur'));
    if (refused) {
      const status = refused === 'NO_LEADER' || refused === 'BAD_TEAM' ? 400 : 409;
      start.flush({ error: 'no', code: refused }, { status, statusText: 'No' });
    } else {
      start.flush(hard ? HARD_BATTLE : weekly ? WEEKLY_BATTLE : BATTLE);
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
    return { fixture, http, element, director, find, text, start, navigate, music, end };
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

  it('introduces the leader in their gym and fights with the last team chosen', async () => {
    const { fixture, start, find, text, director, music } = await open();
    expect(start.request.body).toEqual({ mode: 'gym', leader: 'brock', team: [5, 3] });
    await until(fixture, () => director.waiting());

    expect(text('[data-trainer-name]')).toBe('BROCK');
    expect(text('[data-trainer-detail]')).toBe('Leader · Badge 1');
    expect(text('[data-continue]')).toBe('Let’s battle!');
    expect(director.message()).toBe('Brock challenges you!');
    expect(find('.pg-gimnasio')).not.toBeNull();
    expect(text('.pg-gh')).toContain('Against BROCK · Badge 1');
    expect(music).toHaveBeenCalledWith('leader');
    expect(JSON.parse(sessionStorage.getItem(ONGOING_KEY)!)).toEqual({
      mode: 'gym',
      leader: 'brock',
      gained: 0,
    });
  });

  it('goes on where it was after a reload, and warns before leaving it', async () => {
    const { fixture, find, text } = await fighting({ resumed: true });
    expect(find('app-trainer-intro')).toBeNull();

    void fixture.componentInstance.canLeave();
    fixture.detectChanges();
    expect(text('#leave-battle-text')).toContain('You can challenge Brock again.');
  });

  it('gives the medal of the first win, with its prize and what it opens', async () => {
    const { find, text, end, element } = await fighting();
    await end(wonWith(gymWinOf()));

    expect(find('[data-medal]')).not.toBeNull();
    expect(text('[data-stamp]')).toBe('Badge 1 earned!');
    expect(text('.pg-gh .pg-title')).toBe('Gym Leaders');
    expect(text('[data-result-title]')).toBe('You beat BROCK!');
    expect(text('[data-result-text]')).toBe('Badge 2 is now open.');
    expect(text('[data-cell="reputation"]')).toBe('Reputation+40');
    expect(text('[data-cell="money"]')).toBe('Money+₽1,000');
    expect(text('[data-cell="prize"]')).toBe('PrizeRock Gem');
    expect(find('[data-abandon]')!.classList.contains('hidden')).toBe(true);
    expect(find('[data-medals]')!.getAttribute('href')).toBe('/card');
    expect(find('[data-leaders]')!.getAttribute('href')).toBe('/leaders');
    expect(TestBed.inject(GymStore).medals()).toEqual([]);
    expect(snapshotHtml(element.querySelector('app-gym-result')!)).toMatchSnapshot();
  });

  it.each([
    [{ medal: null, opened: null }, 'You already had badge 1.'],
    [{ opened: null, allMedals: true }, 'You have the 8 badges!'],
  ])('tells what a first win with %o means', async (win, told) => {
    const { find, text, end } = await fighting();
    await end(wonWith(gymWinOf({ ...win, reward: rewardOf({ item: { id: 'x', money: 1500 } }) })));

    expect(text('[data-result-text]')).toBe(told);
    expect(text('[data-cell="prize"]')).toBe('Repeated prize+₽1,500');
    expect(!!find('[data-medal]')).toBe(!('medal' in win));
  });

  it('tells a repeated win, with the way to choose the team again', async () => {
    const { element, find, text, end } = await fighting({ phone: true });
    const reward = rewardOf({ money: 22, reputation: 0, item: null });
    await end(
      wonWith(gymWinOf({ firstWin: false, medal: null, opened: null, reward }), {
        berries: [{ index: 0, berry: 'sitrus-berry', left: 0, holds: false }],
      }),
    );

    expect(find('[data-medal]')).toBeNull();
    expect(text('[data-result-title]')).toBe('Battle won!');
    expect(text('[data-result-text]')).toBe('You beat BROCK again.');
    expect(
      [...element.querySelectorAll('[data-cell]')].map((cell) => cell.getAttribute('data-cell')),
    ).toEqual(['experience', 'money']);
    expect(find('[data-repeat]')!.getAttribute('href')).toBe('/leaders/brock/team');
    expect(find('[data-berries]')).not.toBeNull();
    expect(text('.pg-gh')).toContain('Brock · Badge 1');
  });

  it('counts the rivals beaten in a defeat and tries again with the same team', async () => {
    const { find, text, end, http, fixture, element, navigate } = await fighting();
    await end({
      events: [],
      battle: over('LOST'),
      wallet: { pokedollars: 0, shinyTokens: 0 },
      reputation: { level: 1, points: 0, next: 100 },
    });

    expect(text('[data-result-title]')).toBe('Battle lost!');
    expect(text('[data-result-text]')).toBe('BROCK beat you.');
    expect(text('[data-cell="rivals"]')).toBe('Rivals beaten1 of 3');
    expect(text('[data-cell="medal"]')).toBe('Badge 1Pending');
    expect(snapshotHtml(element.querySelector('app-gym-result')!)).toMatchSnapshot();

    find('[data-again]')!.click();
    const again = http.expectOne(BATTLES_URL);
    expect(again.request.body).toEqual({ mode: 'gym', leader: 'brock', team: [5, 3] });
    // One of them works now: it is chosen again
    again.flush({ error: 'no', code: 'COPY_WORKING' }, { status: 409, statusText: 'Conflict' });
    http.expectOne(ALL_POKEMON_URL).flush(pokemonListResponse());
    await until(fixture, () => navigate.mock.calls.length > 0);
    expect(navigate).toHaveBeenCalledWith('/leaders/brock/team', { replaceUrl: true });
  });

  it.each(['BAD_TEAM', 'LEVEL_TOO_LOW', 'COPY_RESERVED', 'ITEM_REPEATED'])(
    'leads to choose the team when it cannot go: %s',
    async (refused) => {
      const { fixture, navigate } = await open({ refused });
      await until(fixture, () => navigate.mock.calls.length > 0);
      expect(navigate).toHaveBeenCalledWith('/leaders/brock/team', { replaceUrl: true });
    },
  );

  it.each([
    ['MEDAL_CLOSED', 'The leaders of this badge are still locked.'],
    ['NO_LEADER', 'There is no such leader.'],
  ])('does not start by writing the address: %s', async (refused, told) => {
    const { fixture, find, text } = await open({ refused });
    await until(fixture, () => {
      fixture.detectChanges();
      return !!find('[data-zone-closed]');
    });
    expect(text('[data-zone-closed]')).toContain(told);
    expect(text('[data-zones]')).toBe('See leaders');
    expect(find('[data-zones]')!.getAttribute('href')).toBe('/leaders');
  });

  describe('of the weekly challenge', () => {
    const reward = rewardOf({ money: 22, reputation: 0, item: null });

    it('starts it with the last team chosen', async () => {
      const { start } = await open({ weekly: true });
      expect(start.request.body).toEqual({ mode: 'weekly', team: [5, 3] });
    });

    it('wins it without a medal, with no way to fight it again', async () => {
      const { fixture, find, text, end, element, http } = await fighting({ weekly: true });
      const gyms = TestBed.inject(GymStore);
      const won = vi.spyOn(gyms, 'won');
      await end(
        wonWith(gymWinOf({ firstWin: false, medal: null, opened: null, reward }), {
          battle: over('WON', WEEKLY_BATTLE),
        }),
      );

      expect(won).not.toHaveBeenCalled();
      // The server tells whether this week's is the one won
      http.expectOne(GYMS_URL).flush({ ...gymsOf(), weekly: weeklyOf() });
      await until(fixture, () => gyms.weekly()?.won === false);
      expect(find('[data-medal]')).toBeNull();
      expect(text('[data-result-text]')).toBe("You won this week's challenge.");
      expect(find('[data-repeat]')).toBeNull();
      expect(find('[data-leaders]')!.getAttribute('href')).toBe('/leaders');
      expect(snapshotHtml(element.querySelector('app-gym-result')!)).toMatchSnapshot();
    });

    it('leads to choose the team when it cannot go', async () => {
      const { fixture, navigate } = await open({ weekly: true, refused: 'BAD_TEAM' });
      await until(fixture, () => navigate.mock.calls.length > 0);
      expect(navigate).toHaveBeenCalledWith('/leaders/challenge/team', { replaceUrl: true });
    });

    it.each(['CHALLENGE_LOCKED', 'CHALLENGE_WON'])('does not start: %s', async (refused) => {
      const { fixture, find, text } = await open({ weekly: true, refused });
      await until(fixture, () => {
        fixture.detectChanges();
        return !!find('[data-zone-closed]');
      });
      expect(text('[data-zone-closed]')).toContain('There is no weekly challenge to fight');
      expect(find('[data-zones]')!.getAttribute('href')).toBe('/leaders');
    });
  });

  describe('in hard', () => {
    const LOST = {
      events: [],
      battle: over('LOST', HARD_BATTLE),
      wallet: { pokedollars: 0, shinyTokens: 0 },
      reputation: { level: 1, points: 0, next: 100 },
    };

    it('says it is hard and remembers it apart from the normal one', async () => {
      const normal = JSON.stringify({ mode: 'gym', leader: 'brock', gained: 7 });
      sessionStorage.setItem(ONGOING_KEY, normal);
      const { fixture, start, text, find, director } = await open({ hard: true });
      expect(start.request.body).toEqual({
        mode: 'gym',
        leader: 'brock',
        team: [8, 9],
        difficulty: 'hard',
      });
      await until(fixture, () => director.waiting());

      expect(text('[data-trainer-detail]')).toBe('Leader · Badge 1 · Hard');
      expect(text('.pg-gh')).toContain('Against BROCK · Badge 1 · Hard');
      director.proceed();
      await until(fixture, () => !director.busy());
      expect(text('app-hp-box.mebox, [data-bt="mebox"]')).toContain('Lv. 50');
      expect(find('app-hp-box .line-through')).toBeNull();
      expect(sessionStorage.getItem(ONGOING_KEY)).toBe(normal);
      expect(JSON.parse(sessionStorage.getItem(`${ONGOING_KEY}.hard`)!)).toMatchObject({
        leader: 'brock',
        difficulty: 'hard',
      });
    });

    it('goes on with its own battle after a reload', async () => {
      const { text } = await fighting({ hard: true, resumed: true, phone: true });
      expect(text('.pg-gh')).toContain('Brock · Badge 1 · Hard');
    });

    it.each([false, true])('gives its own medal (phone: %s)', async (phone) => {
      const { find, text, end } = await fighting({ hard: true, phone });
      const gym = gymWinOf({ difficulty: 'hard' });
      await end({ ...wonWith(gym), battle: over('WON', HARD_BATTLE) });

      expect(text('[data-stamp]')).toBe('Badge 1 in hard!');
      expect(text('[data-result-text]')).toBe('Badge 2 is now open in hard.');
      expect(text('.pg-gh')).toContain(phone ? 'Brock · Hard' : 'Badge 1 · Hard');
      expect(find('[data-medals]')!.getAttribute('href')).toBe('/card?difficulty=hard');
      expect(find('[data-leaders]')!.getAttribute('href')).toBe('/leaders?difficulty=hard');
    });

    it('tells the last one', async () => {
      const { text, end } = await fighting({ hard: true });
      const gym = gymWinOf({ difficulty: 'hard', opened: null, allMedals: true });
      await end({ ...wonWith(gym), battle: over('WON', HARD_BATTLE) });
      expect(text('[data-result-text]')).toBe('You have the 8 hard badges!');
      expect(TestBed.inject(GymStore).allMedals()).toBe(false);
    });

    it('tries again in hard', async () => {
      const { find, end, http, fixture, navigate } = await fighting({ hard: true });
      await end(LOST);
      expect(find('[data-leaders]')!.getAttribute('href')).toBe('/leaders?difficulty=hard');
      find('[data-again]')!.click();
      const again = http.expectOne(BATTLES_URL);
      expect(again.request.body).toMatchObject({ team: [8, 9], difficulty: 'hard' });
      again.flush({ error: 'no', code: 'BAD_TEAM' }, { status: 400, statusText: 'No' });
      http.expectOne(ALL_POKEMON_URL).flush(pokemonListResponse());
      await until(fixture, () => navigate.mock.calls.length > 0);
      expect(navigate).toHaveBeenCalledWith('/leaders/brock/team?difficulty=hard', {
        replaceUrl: true,
      });
    });

    it('does not start by writing the address while it is closed', async () => {
      const { fixture, find, text } = await open({ hard: true, refused: 'HARD_CLOSED' });
      await until(fixture, () => {
        fixture.detectChanges();
        return !!find('[data-zone-closed]');
      });
      expect(text('[data-zone-closed]')).toContain('Hard mode is still locked.');
      expect(find('[data-zones]')!.getAttribute('href')).toBe('/leaders?difficulty=hard');
    });

    /** The turn that takes the one fighting from a level to the next one, as `after` leaves it */
    async function levellingUp(from: Partial<BattleMember>, after: Partial<BattleMember>) {
      const { fixture, http, director } = await fighting({ hard: true });
      const own = { ...HARD_BATTLE.player.members[0], realLevel: undefined, ...from };
      const withOwn = (member: BattleMember): Battle => ({
        ...HARD_BATTLE,
        version: 2,
        player: { active: 0, members: [member, HARD_BATTLE.player.members[1]] },
      });
      director.shown.set(withOwn(own));
      const final = { ...own, ...after };
      const level = final.realLevel ?? final.level;
      const said = vi.spyOn(director.message, 'set');
      const shown: StatsView[] = [];
      const stats = vi.spyOn(director.stats, 'set').mockImplementation((view) => {
        if (view) {
          shown.push(view as StatsView);
        }
      });
      void fixture.componentInstance['act']({ type: 'move', move: 'scratch' });
      http.expectOne(`${BATTLES_URL}/7/turn`).flush({
        events: [
          { type: 'experience', index: 0, amount: 30, level, experience: 5 },
          { type: 'levelUp', index: 0, level, before: statsOf(150), after: statsOf(156) },
        ],
        battle: withOwn(final),
        wallet: { pokedollars: 0, shinyTokens: 0 },
        reputation: { level: 1, points: 0, next: 100 },
      });
      await until(fixture, () => said.mock.calls.some(([told]) => `${told}`.includes(' grew ')));
      const { level: now, realLevel, hp, maxHp } = director.shown()!.player.members[0];
      await until(fixture, () => shown.length > 0);
      stats.mockRestore();
      await until(fixture, () => !director.busy());
      const told = said.mock.calls.map(([text]) => `${text}`).find((text) => text.includes('grew'));
      return {
        now,
        realLevel,
        hp,
        maxHp,
        told,
        title: shown[0].title,
        subtitle: shown[0].subtitle,
      };
    }

    it('takes one above level 50 from 62 to 63 with nothing of the battle changed', async () => {
      const after = await levellingUp({ realLevel: 62 }, { realLevel: 63, experience: 5 });
      expect(after).toMatchObject({ now: 50, realLevel: 63, hp: 80, maxHp: 120 });
      expect(after.told).toContain('from level 62 to 63');
      expect(after.title).toBe('Level 62 → 63!');
      expect(after.subtitle).toContain('still at level 50 in this battle');
    });

    it('leaves at level 50 one that goes up from it', async () => {
      const after = await levellingUp({}, { realLevel: 51, experience: 5 });
      expect(after).toMatchObject({ now: 50, realLevel: 51, hp: 80, maxHp: 120 });
      expect(after.title).toBe('Level 50 → 51!');
    });

    it('takes to level 50 one that goes over it from below', async () => {
      const after = await levellingUp({ level: 49 }, { level: 50, realLevel: 51, maxHp: 123 });
      expect(after).toMatchObject({ now: 50, realLevel: 51, hp: 83, maxHp: 123 });
      expect(after.title).toBe('Level 49 → 51!');
    });

    it('takes one below it up as ever', async () => {
      const after = await levellingUp({ level: 34 }, { level: 35, maxHp: 126 });
      expect(after).toMatchObject({ now: 35, realLevel: undefined, maxHp: 172, hp: 86 });
      expect(after.title).toBe('Level 35!');
    });
  });
});
