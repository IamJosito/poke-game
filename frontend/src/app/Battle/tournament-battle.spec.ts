import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { Battle, BattleEvent, BattleOutcome, TurnResponse } from '../models/battle.model';
import { TournamentEnd } from '../models/tournament.model';
import { ALL_POKEMON_URL, BATTLES_URL } from '../services/battle.service';
import { CAPTURES_URL } from '../services/capture.service';
import { HELD_ITEMS_URL } from '../services/held-item.service';
import { TOURNAMENT_URL } from '../services/tournament.service';
import { CONFETTI } from '../shared/Feedback/effects-tokens';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { CALM_MOTION, NO_MOTION } from '../shared/reduced-motion';
import { ToastService } from '../shared/Toast/toast.service';
import { HeldItemStore } from '../store/held-item.store';
import { ReputationStore } from '../store/reputation.store';
import { TournamentStore } from '../store/tournament.store';
import { WalletStore } from '../store/wallet.store';
import { battleOf, memberOf } from '../testing/battle';
import { finishAnimations } from '../testing/game-speed';
import { snapshotHtml } from '../testing/html';
import { fakeImages } from '../testing/image';
import { pokemonListResponse } from '../testing/pokemon';
import { ASH_SESSION, storeSession } from '../testing/session';
import { tournamentEndOf, tournamentOf, tournamentRunOf } from '../testing/tournament';
import { BattleComponent } from './battle.component';
import { BattleDirector } from './battle-director';
import { ONGOING_KEY } from './ongoing-battle';

function battleIn(round: number, changes: Partial<Battle> = {}): Battle {
  return battleOf({
    mode: 'tournament',
    trainer: 'BLACK_BELT',
    difficulty: 'VERY_HARD',
    tournament: { round, rival: { index: 1, name: 'Iván', category: 'BLACK_BELT', woman: false } },
    streak: 0,
    ...changes,
  });
}

/** The battle over, with how the tournament is left */
function overWith(end: TournamentEnd, more: Partial<TurnResponse> = {}): TurnResponse {
  const outcome: BattleOutcome = end.won ? 'WON' : 'LOST';
  const fainted = (hp: number) => memberOf({ pokemonId: 74, level: 50, hp, maxHp: 30, moves: [] });
  const rewards: BattleEvent[] = end.won
    ? [{ type: 'rewards', reputation: end.champion ? 150 : 0, money: end.money }]
    : [];
  return {
    events: rewards,
    battle: {
      ...battleIn(end.round),
      version: 2,
      phase: 'ENDED',
      outcome,
      rival: { active: 1, members: [fainted(0), fainted(end.won ? 0 : 12)] },
    },
    wallet: { pokedollars: 5000, shinyTokens: 0 },
    reputation: { level: 3, points: 40, next: 100 },
    tournament: end,
    ...more,
  };
}

describe('BattleComponent in the tournament', () => {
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
    battle = battleIn(1),
    known = true,
  } = {}) {
    storeSession(ASH_SESSION);
    if (resumed) {
      sessionStorage.setItem(ONGOING_KEY, JSON.stringify({ mode: 'tournament', gained: 0 }));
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
            snapshot: { queryParamMap: convertToParamMap({ mode: 'tournament' }) },
          },
        },
        { provide: CALM_MOTION, useValue: () => true },
        { provide: NO_MOTION, useValue: () => true },
        { provide: PHONE_SCREEN, useValue: () => phone },
        { provide: CONFETTI, useValue: { fire: vi.fn(), clear: vi.fn(), textShape: vi.fn() } },
      ],
    });
    const store = TestBed.inject(TournamentStore);
    const http = TestBed.inject(HttpTestingController);
    if (known) {
      const loading = store.load();
      http
        .expectOne(TOURNAMENT_URL)
        .flush(tournamentOf(tournamentRunOf((battle.tournament?.round ?? 1) - 1)));
      await loading;
    }
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(BattleComponent);
    const element = fixture.nativeElement as HTMLElement;
    document.body.append(element);
    TestBed.tick();
    const start = http.expectOne(resumed ? `${BATTLES_URL}/current?mode=tournament` : BATTLES_URL);
    http.expectOne(ALL_POKEMON_URL).flush(pokemonListResponse('bulbasaur', 'ivysaur'));
    if (refused) {
      start.flush({ error: 'no', code: refused }, { status: 409, statusText: 'No' });
    } else {
      start.flush(battle);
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
    return { fixture, http, element, director, find, text, start, navigate, end, store };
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

  it('introduces the rival by their name in the stadium', async () => {
    const { fixture, start, find, text, director, store } = await open();
    expect(start.request.body).toEqual({ mode: 'tournament' });
    await until(fixture, () => director.waiting());

    expect(text('[data-trainer-name]')).toBe('BLACK BELT IVÁN');
    expect(text('[data-trainer-detail]')).toBe('Round of 16');
    expect(director.message()).toBe('BLACK BELT IVÁN wants to battle!');
    expect(text('[data-continue]')).toBe('Continue');
    expect(find('.pg-torneo')).not.toBeNull();
    expect(text('.pg-gh')).toContain('Against BLACK BELT IVÁN · Random Tournament · Round of 16');
    expect(store.run()!.battle).toBe(true);
  });

  it('introduces a woman with her sprite', async () => {
    const { fixture, text, find, director } = await open({
      phone: true,
      battle: battleIn(2, {
        trainer: 'EXPERT',
        tournament: {
          round: 2,
          rival: { index: 2, name: 'Rosa', category: 'EXPERT', woman: true },
        },
      }),
    });
    await until(fixture, () => director.waiting());
    expect(text('[data-trainer-name]')).toBe('EXPERT ROSA');
    expect(find<HTMLImageElement>('[data-bt="trainer"]')!.src).toContain('expertf-gen6');
    expect(text('.pg-gh')).toContain('Expert Rosa · Quarterfinals');
  });

  it('goes on with a battle left halfway, without introducing the rival again', async () => {
    const { fixture, director, find } = await open({
      battle: battleIn(1, { version: 4, turn: 3 }),
    });
    await until(fixture, () => !director.busy() && director.menu() === 'main');
    expect(find('app-trainer-intro')).toBeNull();
    // Nobody gains experience
    expect(find('.mebox [data-exp]')!.classList).toContain('invisible');
  });

  it('asks for the tournament when the battle is opened by its address', async () => {
    const { fixture, http, director, store } = await open({ known: false });
    await until(fixture, () => director.waiting());
    http.expectOne(TOURNAMENT_URL).flush(tournamentOf(tournamentRunOf(0, { battle: true })));
    await until(fixture, () => store.run() !== null);
    expect(store.run()!.battle).toBe(true);
  });

  it('leaves the battle as it is, without giving it up', async () => {
    const { fixture, http, find, text, store } = await fighting();
    const leaving = fixture.componentInstance.canLeave();
    fixture.detectChanges();
    expect(text('#leave-battle-text')).toContain('you can go on later');
    find('[data-pause]')!.click();
    expect(await leaving).toBe(true);
    http.expectNone(`${BATTLES_URL}/7`);
    expect(sessionStorage.getItem(ONGOING_KEY)).toBeNull();
    expect(store.run()!.battle).toBe(true);
  });

  it('gives it up as a defeat, and tells what is kept', async () => {
    const { fixture, http, find, store } = await fighting({ battle: battleIn(2) });
    const success = vi.spyOn(TestBed.inject(ToastService), 'success');
    const leaving = fixture.componentInstance.canLeave();
    fixture.detectChanges();
    find('[data-leave]')!.click();
    http
      .expectOne(`${BATTLES_URL}/7`)
      .flush({ berries: [], tournament: tournamentEndOf(2, false) });
    expect(await leaving).toBe(true);
    expect(store.run()).toBeNull();
    expect(success).toHaveBeenCalledWith(
      'Out in the quarterfinals. You keep the ₽100 you had won.',
    );
  });

  it.each([false, true])('pays a round and leads to the bracket (phone: %s)', async (phone) => {
    const { find, text, end, store, http } = await fighting({ phone });
    http.match(CAPTURES_URL);
    await end(
      overWith(tournamentEndOf(1), {
        // The berry was lent, so nothing of the player is asked for again
        events: [
          { type: 'item', side: 'PLAYER', pokemonId: 4, item: 'sitrus-berry', spent: true },
          { type: 'rewards', reputation: 0, money: 100 },
        ],
      }),
    );

    expect(text('[data-result-title]')).toBe('Round won!');
    expect(text('[data-result-text]')).toBe('You reach the quarterfinals.');
    expect(text('[data-cell="rounds"]')).toBe('Round1 of 4');
    expect(text('[data-cell="money"]')).toBe('Money+₽100');
    expect(find('[data-cell="reputation"]')).toBeNull();
    expect(text('app-tournament-result')).not.toContain('Experience');
    expect(find('[data-bracket]')!.getAttribute('href')).toBe('/battles/tournament/bracket');
    expect(store.news()).toBe(1);
    expect(store.run()).toMatchObject({ round: 2, battle: false });
    expect(TestBed.inject(WalletStore).wallet().pokedollars).toBe(5000);
    http.expectNone(CAPTURES_URL);
    http.expectNone(HELD_ITEMS_URL);
    // A reload here goes back to the bracket rather than on to the next battle
    expect(sessionStorage.getItem(ONGOING_KEY)).toBeNull();
    expect(TestBed.inject(Location).path()).toBe('/battles/tournament/bracket');
    expect(snapshotHtml(find('app-tournament-result')!)).toMatchSnapshot();
  });

  it('tells how far the player got and what they keep, and draws another one', async () => {
    const { fixture, find, text, end, http, navigate, store } = await fighting({
      battle: battleIn(3),
    });
    await end(overWith(tournamentEndOf(3, false)));

    expect(text('[data-result-title]')).toBe('Out in the semifinal');
    expect(text('[data-cell="rounds"]')).toBe('Rounds won2 of 4');
    expect(text('[data-cell="money"]')).toBe('Money won₽240');
    expect(find('[data-back]')!.getAttribute('href')).toBe('/battles');
    expect(fixture.componentInstance.canLeave()).toBe(true);
    expect(snapshotHtml(find('app-tournament-result')!)).toMatchSnapshot();

    const error = vi.spyOn(TestBed.inject(ToastService), 'error');
    find('[data-another]')!.click();
    http.expectOne({ method: 'POST', url: TOURNAMENT_URL }).error(new ProgressEvent('error'));
    await until(fixture, () => error.mock.calls.length > 0);
    find('[data-another]')!.click();
    http.expectOne({ method: 'POST', url: TOURNAMENT_URL }).flush(tournamentRunOf());
    await until(fixture, () => navigate.mock.calls.length > 0);
    expect(navigate).toHaveBeenCalledWith('/battles/tournament/team');
    expect(store.news()).toBe('draw');
  });

  it.each([false, true])('gives the trophy and the item (phone: %s)', async (phone) => {
    const { element, find, text, end, http, store } = await fighting({
      battle: battleIn(4),
      phone,
    });
    // The Bag has been opened before
    TestBed.inject(HeldItemStore).show();
    TestBed.tick();
    http.match(HELD_ITEMS_URL).forEach((request) => request.flush({ items: [] }));
    await end(overWith(tournamentEndOf(4)));

    expect(text('.pg-gh')).toContain('Random TournamentFinal');
    expect(text('[data-stamp]')).toBe('You won the tournament!');
    expect(element.querySelectorAll('[data-cup] app-mini-sprite')).toHaveLength(3);
    expect(text('[data-result-title]')).toBe('Rare item: Leftovers');
    expect(text('[data-cell="money"]')).toBe('Money+₽370');
    expect(text('[data-cell="reputation"]')).toBe('Reputation+150');
    expect(store.run()).toBeNull();
    // The Bag has it with no reload
    expect(http.match(HELD_ITEMS_URL).length).toBeGreaterThan(0);
    expect(TestBed.inject(ReputationStore).reputation()?.level).toBe(3);
    expect(snapshotHtml(find('[data-cup]')!)).toMatchSnapshot();
  });

  it('pays money to who has every rare item', async () => {
    const { text, end } = await fighting({ battle: battleIn(4) });
    await end(overWith({ ...tournamentEndOf(4), item: { id: null, money: 200 } }));
    expect(text('[data-result-title]')).toBe('₽200 extra');
    expect(text('[data-result-text]')).toBe('You already have every rare item.');
  });

  it.each([
    [false, 'NO_TOURNAMENT', [{ replaceUrl: true }]],
    [true, 'NO_BATTLE', []],
  ])(
    'leads to the bracket when there is no battle (reloaded: %s)',
    async (resumed, refused, extras) => {
      const { fixture, navigate } = await open({ resumed, refused });
      await until(fixture, () => navigate.mock.calls.length > 0);
      expect(navigate).toHaveBeenCalledWith('/battles/tournament/bracket', ...extras);
    },
  );
});
