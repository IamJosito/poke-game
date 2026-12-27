import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { Battle, BattleOutcome, TurnResponse } from '../models/battle.model';
import { GymWin } from '../models/gym.model';
import { ALL_POKEMON_URL, BATTLES_URL } from '../services/battle.service';
import { CONFETTI } from '../shared/Feedback/effects-tokens';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { CALM_MOTION, NO_MOTION } from '../shared/reduced-motion';
import { SoundService } from '../sound/sound.service';
import { GymStore } from '../store/gym.store';
import { battleOf, memberOf } from '../testing/battle';
import { finishAnimations } from '../testing/game-speed';
import { gymWinOf, rewardOf } from '../testing/gyms';
import { snapshotHtml } from '../testing/html';
import { fakeImages } from '../testing/image';
import { pokemonListResponse } from '../testing/pokemon';
import { ASH_SESSION, storeSession } from '../testing/session';
import { BattleComponent } from './battle.component';
import { BattleDirector } from './battle-director';
import { ONGOING_KEY } from './ongoing-battle';

const BATTLE = battleOf({
  mode: 'gym',
  trainer: 'GYM_LEADER',
  difficulty: 'BOSS',
  leader: 'brock',
  medal: 1,
  streak: 0,
});

/** The battle over, with the last one of whoever lost fainted */
function over(outcome: BattleOutcome): Battle {
  const fainted = (hp: number) => memberOf({ pokemonId: 74, level: 11, hp, maxHp: 30, moves: [] });
  return {
    ...BATTLE,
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

  async function open({ phone = false, resumed = false, refused = '' } = {}) {
    storeSession(ASH_SESSION);
    if (resumed) {
      sessionStorage.setItem(
        ONGOING_KEY,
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
            snapshot: { queryParamMap: convertToParamMap({ mode: 'gym', leader: 'brock' }) },
          },
        },
        { provide: CALM_MOTION, useValue: () => true },
        { provide: NO_MOTION, useValue: () => true },
        { provide: PHONE_SCREEN, useValue: () => phone },
        { provide: CONFETTI, useValue: { fire: vi.fn(), clear: vi.fn(), textShape: vi.fn() } },
      ],
    });
    TestBed.inject(GymStore).keepTeam([5, 3]);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const music = vi.spyOn(TestBed.inject(SoundService), 'holdMusic');
    const fixture = TestBed.createComponent(BattleComponent);
    const element = fixture.nativeElement as HTMLElement;
    document.body.append(element);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    const start = http.expectOne(resumed ? `${BATTLES_URL}/current?mode=gym` : BATTLES_URL);
    http.expectOne(ALL_POKEMON_URL).flush(pokemonListResponse('bulbasaur', 'ivysaur'));
    if (refused) {
      const status = refused === 'NO_LEADER' || refused === 'BAD_TEAM' ? 400 : 409;
      start.flush({ error: 'no', code: refused }, { status, statusText: 'No' });
    } else {
      start.flush(BATTLE);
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
});
