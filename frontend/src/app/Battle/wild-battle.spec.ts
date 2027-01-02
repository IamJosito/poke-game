import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { CaptureAnimator } from '../Minigames/CircleCatch/capture-animator';
import { Battle, BattleEvent, TurnResponse } from '../models/battle.model';
import { ALL_POKEMON_URL, BATTLES_URL } from '../services/battle.service';
import { INVENTORY_URL } from '../services/inventory.service';
import { CONFETTI, VIBRATE } from '../shared/Feedback/effects-tokens';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { CALM_MOTION, NO_MOTION } from '../shared/reduced-motion';
import { ToastService } from '../shared/Toast/toast.service';
import { battleOf, memberOf } from '../testing/battle';
import { copyOf } from '../testing/captures';
import { WalletStore } from '../store/wallet.store';
import { finishAnimations } from '../testing/game-speed';
import { snapshotHtml } from '../testing/html';
import { inventoryOf } from '../testing/inventory';
import { pokemonListResponse } from '../testing/pokemon';
import { ASH_SESSION, storeSession } from '../testing/session';
import { BattleComponent } from './battle.component';
import { ONGOING_KEY } from './ongoing-battle';
import { BattleDirector } from './battle-director';
import { fakeImages } from '../testing/image';

const TURN = `${BATTLES_URL}/7/turn`;

/** Against a wild Ivysaur, with 8 of its 32 HP left */
function wildBattle(changes: Partial<Battle> = {}, rival: Parameters<typeof memberOf>[0] = {}) {
  return battleOf({
    mode: 'wild',
    trainer: null,
    canFlee: true,
    streak: 0,
    rival: {
      active: 0,
      members: [
        memberOf({
          pokemonId: 2,
          types: ['grass', 'poison'],
          level: 12,
          hp: 8,
          maxHp: 32,
          moves: [],
          ...rival,
        }),
      ],
    },
    ...changes,
  });
}

const ENDED = { version: 2, phase: 'ENDED' } as const;
/** A rare one never caught before, with the berry and an effect on the ball */
const EARNED = {
  pokedollars: 3875,
  shinyTokens: 0,
  firstCaptureBonus: 500,
  berryBonus: 900,
  effectBonus: 675,
  rarity: 'rare',
} as const;
const WALLET = { pokedollars: 500, shinyTokens: 0 };

const thrown = (caught: boolean, shakes: number): BattleEvent => ({
  type: 'ball',
  ball: 'poke-ball',
  shakes,
  caught,
});

describe('BattleComponent against a wild Pokémon', () => {
  // As in the spec of the rest of the battles: the pauses add up to seconds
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
  });

  async function settle(fixture: ComponentFixture<BattleComponent>) {
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }

  /** Moves at once; `gap` is how far from the Pokémon the ball lands */
  function fakeAnimator() {
    const move = () => vi.fn(() => Promise.resolve());
    const gap = { x: 0, y: 0 };
    return {
      gap,
      startRing: vi.fn(() => ({ size: () => 0.5, stop: vi.fn() })),
      startMovement: vi.fn(() => ({ pause: vi.fn(), resume: vi.fn(), stop: vi.fn() })),
      offset: vi.fn((_: Element, to: Element) =>
        to.hasAttribute('data-anchor') ? { x: 0, y: -200 } : { ...gap },
      ),
      drag: vi.fn(),
      snapBack: move(),
      fly: move(),
      miss: move(),
      impact: move(),
      absorb: move(),
      shake: vi.fn((..._: unknown[]) => Promise.resolve()),
      celebrate: move(),
      breakOut: move(),
      rest: vi.fn(),
      reset: vi.fn(),
    };
  }

  async function started({
    phone = false,
    battle = wildBattle(),
    balls = 3,
    query = {} as Record<string, string>,
    body = { mode: 'wild' } as object,
  } = {}) {
    storeSession(ASH_SESSION);
    const animator = fakeAnimator();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        fakeImages({ cached: true }).provider,
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ mode: 'wild', ...query }) } },
        },
        { provide: CaptureAnimator, useValue: animator },
        { provide: CALM_MOTION, useValue: () => true },
        { provide: NO_MOTION, useValue: () => true },
        { provide: PHONE_SCREEN, useValue: () => phone },
        { provide: VIBRATE, useValue: vi.fn() },
        { provide: CONFETTI, useValue: { fire: vi.fn(), clear: vi.fn(), textShape: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(BattleComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    const element = fixture.nativeElement as HTMLElement;
    const director = fixture.debugElement.injector.get(BattleDirector);
    const find = <T extends HTMLElement>(selector: string) => element.querySelector<T>(selector);
    const play = async () => {
      await finishAnimations(
        (async () => {
          do {
            await new Promise((resolve) => setTimeout(resolve, 20));
          } while (director.busy());
        })(),
      );
      await settle(fixture);
    };
    const start = http.expectOne(BATTLES_URL);
    expect(start.request.body).toEqual(body);
    start.flush(battle);
    http.expectOne(ALL_POKEMON_URL).flush(pokemonListResponse('bulbasaur', 'ivysaur'));
    http.expectOne(INVENTORY_URL).flush(
      inventoryOf({
        pokeballs: balls
          ? [
              { id: 'poke-ball', quantity: balls },
              { id: 'net-ball', quantity: 1 },
            ]
          : [],
      }),
    );
    await play();
    const click = async (selector: string) => {
      find(selector)!.click();
      await settle(fixture);
    };
    const told: string[] = [];
    const set = director.message.set.bind(director.message);
    director.message.set = (text: string) => {
      told.push(text);
      set(text);
    };
    /** Takes a ball and throws it straight; the request is left for the test to answer */
    const throwBall = async (ball = 'poke-ball') => {
      await click('[data-balls]');
      await click(`[data-ball="${ball}"]`);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      await settle(fixture);
      await settle(fixture);
      return http.expectOne(TURN);
    };
    /** What a turn gave, once it is told */
    const answer = async (
      request: ReturnType<typeof http.expectOne>,
      changes: Partial<TurnResponse>,
    ) => {
      request.flush({ events: [], battle: wildBattle({ version: 2 }), ...changes });
      for (let ticks = 0; ticks < 6; ticks++) {
        await settle(fixture);
      }
      await play();
    };
    return {
      fixture,
      http,
      element,
      director,
      find,
      click,
      play,
      told,
      throwBall,
      answer,
      animator,
    };
  }

  const main = (element: HTMLElement) => element.querySelector<HTMLElement>('.bt-root')!;

  it('puts the balls in the menu, with how many there are, and the way out in the header', async () => {
    const { element, find } = await started();

    expect(find('[data-balls]')!.textContent).toMatch(/Poké Balls\s+×4/);
    expect(find('app-battle-menu [data-flee]')).toBeNull();
    expect(find('.pg-gh [data-flee]')!.textContent).toContain('Run');
    expect(find('.pg-title')!.textContent).toBe('Tall grass');
    // Without what the animation of the buttons and the framework leave, which depend on the moment
    expect(
      [...element.querySelectorAll('.pg-act > .pg-btn')].map(({ textContent }) =>
        textContent!.replace(/\s+/g, ' ').trim(),
      ),
    ).toEqual(['Fight', 'Poké Balls ×4', 'Pokémon', 'Stats']);
    expect(main(element).querySelector('app-circle-catch')).toBeNull();
  });

  it('turns the balls off when there are none, or when the wild one cannot be seen', async () => {
    const none = await started({ balls: 0 });
    expect(none.find('[data-balls]')!.getAttribute('aria-disabled')).toBe('true');
    expect(none.find('[data-ball-count]')!.textContent).toContain('None left');
    await none.click('[data-balls]');
    expect(none.find('app-ball-picker')).toBeNull();
    TestBed.resetTestingModule();

    const hidden = await started({ battle: wildBattle({}, { hiding: 'dig' }) });
    expect(hidden.find('[data-ball-count]')!.textContent).toContain('Out of sight');
    await hidden.click('[data-balls]');
    expect(hidden.find('app-ball-picker')).toBeNull();
  });

  it('moves the wild one at the pace of its species while a ball is in hand', async () => {
    const { animator, click } = await started();

    await click('[data-balls]');
    await click('[data-ball="poke-ball"]');

    // The base speed of Ivysaur, the last thing the movement is told
    const calls = animator.startMovement.mock.calls as unknown[][];
    expect(calls.at(-1)?.at(-1)).toBe(60);
  });

  it('lets a ball be chosen, changed and put back without spending anything', async () => {
    const { element, http, find, click } = await started();

    await click('[data-balls]');
    expect(snapshotHtml(find('app-ball-picker')!)).toMatchSnapshot();
    expect(find('[data-wild]')!.textContent).toContain('IVYSAUR · 25% HP');
    expect(find<HTMLButtonElement>('[data-ball="great-ball"]')!.disabled).toBe(true);

    await click('[data-ball="net-ball"]');
    expect(find('app-ball-picker')).toBeNull();
    expect(find('app-circle-catch [data-message]')!.textContent).toContain(
      'Throw the ball at IVYSAUR!',
    );
    expect(find('app-circle-catch [data-hp]')!.textContent).toBe('25% HP');
    expect(find('app-circle-catch [data-temper]')).toBeNull();
    expect(element.querySelector('app-circle-catch app-hp-box')).not.toBeNull();
    // The battle is still there behind, as it was
    expect(find('app-game-frame')!.classList.contains('hidden')).toBe(true);

    await click('[data-change-ball]');
    await click('[data-close-x]');
    expect(find('[data-change-ball]')!.textContent).toContain('Net Ball');
    await click('[data-to-battle]');
    expect(find('app-circle-catch')).toBeNull();
    expect(find('[data-ball-count]')!.textContent).toContain('×4');

    await click('[data-balls]');
    await click('[data-back-to-battle]');
    expect(find('app-ball-picker')).toBeNull();
    http.expectNone(TURN);
  });

  it('loses the ball and the turn when the wild one gets out', async () => {
    const { throwBall, answer, find, told, animator, director } = await started();

    const request = await throwBall();
    expect(request.request.body).toEqual({
      version: 1,
      action: { type: 'ball', ball: 'poke-ball', throw: 'great' },
    });
    const spent = vi.spyOn(director.brokeOut, 'set');
    await answer(request, {
      events: [
        thrown(false, 2),
        { type: 'move', side: 'RIVAL', move: 'tackle' },
        { type: 'damage', side: 'PLAYER', amount: 5, hp: 36, source: 'MOVE' },
      ],
    });

    expect(animator.shake.mock.calls[0][2]).toBe(2);
    expect(animator.breakOut).toHaveBeenCalled();
    expect(told).toContain('Oh no! It broke free from the ball.');
    expect(told.some((text) => text.includes('IVYSAUR used'))).toBe(true);
    expect(spent).toHaveBeenCalledWith({ ball: 'Poké Ball', missed: false, returned: false });
    expect(find('app-circle-catch')).toBeNull();
    expect(find('[data-ball-count]')!.textContent).toContain('×3');
    expect(director.menu()).toBe('main');
    expect(director.hint()).toBe('');
    // A reload would go on after the throw
    expect(sessionStorage.getItem(ONGOING_KEY)).toContain('"mode":"wild"');
  });

  it('also loses them with a ball that does not touch it', async () => {
    const { throwBall, answer, told, animator } = await started();
    animator.gap.x = 500;

    const request = await throwBall();
    expect(request.request.body.action.throw).toBe('missed');
    await answer(request, { events: [thrown(false, 0)] });

    expect(animator.miss).toHaveBeenCalled();
    expect(animator.absorb).not.toHaveBeenCalled();
    expect(told).toContain('You missed! The ball did not touch the Pokémon.');
  });

  it.each([
    ['a wide screen', false],
    ['a phone', true],
  ])('ends with the wild one caught, on %s', async (_, phone) => {
    const { fixture, throwBall, answer, find, animator, director, http } = await started({
      phone,
    });
    const paid = vi.fn();
    TestBed.inject(WalletStore).earned.subscribe(paid);

    await answer(await throwBall(), {
      events: [
        thrown(true, 3),
        { type: 'experience', index: 0, amount: 10, level: 15, experience: 95 },
        { type: 'end', outcome: 'CAUGHT' },
      ],
      battle: wildBattle({ ...ENDED, outcome: 'CAUGHT' }),
      wallet: WALLET,
      caught: {
        copy: copyOf({ pokemonId: 2 }),
        quantity: 1,
        reputationGained: 22,
        heldItem: { id: 'leftovers', money: null },
        earned: EARNED,
      },
    });

    expect(animator.celebrate).toHaveBeenCalled();
    expect(director.menu()).toBe('over');
    // The header follows without a reload, and its receipt breaks the money down
    expect(TestBed.inject(WalletStore).wallet()).toEqual(WALLET);
    expect(paid).toHaveBeenCalledExactlyOnceWith(EARNED);
    expect(find('[data-cell="money"]')!.textContent).toContain('+₽3,875');
    // On phones there is no wallet to show it under
    expect(find('[data-receipt]') !== null).toBe(phone);
    if (phone) {
      expect(find('[data-receipt-line="effect"]')!.textContent).toContain('+₽675');
      find('[data-close-receipt]')!.click();
      await settle(fixture);
      expect(find('[data-receipt]')).toBeNull();
    }
    expect(find('[data-stamp]')!.textContent).toBe('Caught!');
    expect(find('[data-rarity]')!.textContent).toBe('Rare');
    expect(find('[data-flee]')).toBeNull();
    expect(snapshotHtml(find('app-wild-result')!)).toMatchSnapshot();
    expect(sessionStorage.getItem(ONGOING_KEY)).toBeNull();

    find('[data-again]')!.click();
    http.expectOne(BATTLES_URL);
  });

  it('tells a catch that was not kept, and one of a species that was already there', async () => {
    const first = await started();
    const events: BattleEvent[] = [thrown(true, 3), { type: 'end', outcome: 'CAUGHT' }];
    const battle = wildBattle({ ...ENDED, outcome: 'CAUGHT' });
    await first.answer(await first.throwBall(), {
      events,
      battle,
      wallet: WALLET,
      caught: {
        copy: null,
        quantity: 2,
        reputationGained: 11,
        heldItem: null,
        earned: { ...EARNED, shinyTokens: 1 },
      },
    });
    expect(first.find('[data-cell="copy"]')!.textContent).toContain('Boxes full');
    expect(first.find('[data-cell="money"]')!.textContent).toContain('+₽3,875 · +1 ✦');
    expect(first.find('[data-cell="pokedex"]')!.textContent).toContain('Registered');
    TestBed.resetTestingModule();

    const second = await started();
    await second.answer(await second.throwBall(), {
      events,
      battle,
      wallet: WALLET,
      caught: {
        copy: copyOf({ pokemonId: 2 }),
        quantity: 3,
        reputationGained: 11,
        heldItem: { id: 'leftovers', money: 10_000 },
        earned: { pokedollars: 1800, shinyTokens: 0, firstCaptureBonus: 0, rarity: 'rare' },
      },
    });
    expect(second.find('[data-cell="copy"]')!.textContent).toContain('no. 3');
    // What the repeated item paid is told apart
    expect(second.find('[data-cell="money"]')!.textContent).toMatch(/\+₽1,800$/);
    expect(second.find('[data-berries]')!.textContent).toContain('repeated');
  });

  it('tells the multiplier of a catch and the tag of the tier it has reached', async () => {
    const screen = await started();
    let pill = '';
    const set = screen.director.result.set.bind(screen.director.result);
    screen.director.result.set = (result) => {
      set(result);
      TestBed.tick();
      TestBed.tick();
      pill ||= screen.find('[data-tier-pill]')?.textContent ?? '';
    };
    await screen.answer(await screen.throwBall(), {
      events: [thrown(true, 3), { type: 'end', outcome: 'CAUGHT' }],
      battle: wildBattle({ ...ENDED, outcome: 'CAUGHT' }),
      wallet: WALLET,
      caught: {
        copy: copyOf({ pokemonId: 2 }),
        quantity: 1,
        reputationGained: 20,
        reputationBoost: { multiplier: 20, streak: 3, tierUp: true },
        heldItem: null,
        earned: EARNED,
      },
    });

    const cell = screen.find('[data-cell="reputation"]')!;
    expect(cell.textContent!.replace(/\s+/g, ' ')).toContain('Reputation ×2');
    expect(cell.textContent).toContain('+20 REP');
    expect(pill).toContain('Streak of 3 · Reputation ×2');
  });

  it('does not break down a catch without any bonus, nor pay a unique one already owned', async () => {
    const { throwBall, answer, find, fixture } = await started({ phone: true });
    const paid = vi.fn();
    TestBed.inject(WalletStore).earned.subscribe(paid);
    await answer(await throwBall(), {
      events: [thrown(true, 3), { type: 'end', outcome: 'CAUGHT' }],
      battle: wildBattle({ ...ENDED, outcome: 'CAUGHT' }),
      wallet: WALLET,
      caught: {
        copy: null,
        quantity: 1,
        reputationGained: 0,
        heldItem: null,
        earned: { pokedollars: 0, shinyTokens: 0, firstCaptureBonus: 0, rarity: null },
      },
    });
    await settle(fixture);

    expect(find('[data-cell="money"]')!.textContent).toMatch(/\+₽0$/);
    expect(find('[data-receipt]')).toBeNull();
    expect(paid).not.toHaveBeenCalled();
  });

  it('says that one knocked out can no longer be caught, without any money', async () => {
    const { click, http, answer, find } = await started();

    await click('[data-fight]');
    await click('[data-move="scratch"]');
    await answer(http.expectOne(TURN), {
      events: [
        { type: 'move', side: 'PLAYER', move: 'scratch' },
        { type: 'damage', side: 'RIVAL', amount: 8, hp: 0, source: 'MOVE' },
        { type: 'fainted', side: 'RIVAL' },
        { type: 'rewards', reputation: 10, money: 0 },
        { type: 'end', outcome: 'WON' },
      ],
      battle: wildBattle({ ...ENDED, outcome: 'WON' }, { hp: 0 }),
      wallet: WALLET,
    });

    expect(find('[data-caught]')).toBeNull();
    expect(find('[data-cell="money"]')).toBeNull();
    expect(snapshotHtml(find('app-wild-result')!)).toMatchSnapshot();
    expect(find<HTMLAnchorElement>('[data-exit]')!.getAttribute('href')).toBe('/battles/wild');
  });

  it('leaves once it has fled, and tells a defeat with its own way out', async () => {
    const fled = await started();
    const go = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    await fled.click('[data-flee]');
    const flight = fled.http.expectOne(TURN);
    expect(flight.request.body.action).toEqual({ type: 'flee' });
    await fled.answer(flight, {
      events: [
        { type: 'message', key: 'FLED', side: 'PLAYER' },
        { type: 'end', outcome: 'FLED' },
      ],
      battle: wildBattle({ ...ENDED, outcome: 'FLED' }),
      wallet: WALLET,
    });
    expect(go).toHaveBeenCalledWith('/battles/wild');
    TestBed.resetTestingModule();

    const lost = await started();
    await lost.click('[data-fight]');
    await lost.click('[data-move="scratch"]');
    await lost.answer(lost.http.expectOne(TURN), {
      events: [{ type: 'end', outcome: 'LOST' }],
      battle: wildBattle({ ...ENDED, outcome: 'LOST' }),
      wallet: WALLET,
    });
    expect(lost.find('[data-again]')!.textContent).toContain('Look for another');
    expect(lost.find('[data-story]')!.textContent).toContain('Back');
  });

  it('keeps the ball in the hand when the throw could not be sent', async () => {
    const { throwBall, find, fixture, director } = await started();
    const told = vi.spyOn(TestBed.inject(ToastService), 'error');

    (await throwBall()).flush('', { status: 500, statusText: 'Server Error' });
    await settle(fixture);
    await settle(fixture);

    expect(told).toHaveBeenCalledWith('The battle could not be reached.');
    expect(find('app-circle-catch')).not.toBeNull();
    expect(find('[data-change-ball]')!.textContent).toContain('×3');
    expect(director.busy()).toBe(false);
  });

  it('goes back to the battle, with the real count, when the server says there was none', async () => {
    const { throwBall, find, fixture, http, play } = await started();

    (await throwBall()).flush(
      { error: 'no', code: 'NO_BALL' },
      { status: 409, statusText: 'Conflict' },
    );
    await settle(fixture);
    http.expectOne(INVENTORY_URL).flush(inventoryOf({ pokeballs: [] }));
    await play();

    expect(find('app-circle-catch')).toBeNull();
    expect(find('[data-error]')).toBeNull();
    expect(find('[data-ball-count]')!.textContent).toContain('None left');
  });

  it('asks before leaving, telling that the wild one will get away', async () => {
    const { fixture, find } = await started();

    void fixture.componentInstance.canLeave();
    await settle(fixture);

    expect(find('app-leave-dialog')!.textContent).toContain('the wild Pokémon will get away');
  });

  const chain = { pokemonId: 2, length: 6, percent: 3, full: false };

  it.each([
    ['a wide screen', false, 'Ivysaur chain ×6 · +3% shiny'],
    ['a phone', true, 'Chain ×6 · +3% shiny'],
  ])('tells the shiny chain over the battle, on %s', async (_, phone, told) => {
    const { element, find } = await started({ phone, battle: wildBattle({ chain }) });

    const header = find('[data-testid="game-frame"] .pg-gh')!;
    expect(header.textContent).toContain(told);
    expect(find('[data-chain]') !== null).toBe(!phone);
    expect(snapshotHtml(element.querySelector<HTMLElement>('.pg-gh')!)).toMatchSnapshot();
  });

  it.each([
    ['a wide screen', false, 'Ivysaur chain ×10 · +5% shiny (max)'],
    ['a phone', true, 'Chain ×10 · +5% shiny (max)'],
  ])('says when the chain cannot add more, on %s', async (_, phone, told) => {
    const full = { pokemonId: 2, length: 10, percent: 5, full: true };

    const { find } = await started({ phone, battle: wildBattle({ chain: full }) });

    expect(find('.pg-gh')!.textContent).toContain(told);
  });

  it.each([
    ['a wide screen', false, 'Chain ×7'],
    ['a phone', true, 'Shiny chain ×7'],
  ])('tells what the chain adds once the wild one is caught, on %s', async (_, phone, label) => {
    const { throwBall, answer, find } = await started({ phone, battle: wildBattle({ chain }) });

    await answer(await throwBall(), {
      events: [thrown(true, 3), { type: 'end', outcome: 'CAUGHT' }],
      battle: wildBattle({
        ...ENDED,
        outcome: 'CAUGHT',
        chain: { ...chain, length: 7, percent: 3.5 },
      }),
      wallet: WALLET,
      caught: {
        copy: copyOf({ pokemonId: 2 }),
        quantity: 1,
        reputationGained: 11,
        heldItem: null,
        earned: EARNED,
      },
    });

    expect(find('[data-cell="chain"]')!.textContent).toContain(label);
    expect(find('[data-cell="chain"]')!.textContent).toContain('+3.5%');
    expect(find('[data-chain]')).toBeNull();
    expect(snapshotHtml(find('app-wild-result')!)).toMatchSnapshot();
  });

  it('says nothing of a chain without the upgrade', async () => {
    const { find } = await started();

    expect(find('[data-chain]')).toBeNull();
    expect(find('.pg-gh')!.textContent).not.toContain('shiny');
  });

  it('blows the whistle for the first battle only, and takes it out of the address', async () => {
    const { http } = await started({
      query: { zone: 'costa', species: '25' },
      body: { mode: 'wild', zone: 'costa', species: 25 },
    });

    expect(TestBed.inject(Location).path()).toBe('/battle?mode=wild&zone=costa');
    http.expectNone(BATTLES_URL);
  });

  const GENTLE = `${BATTLES_URL}/gentle-hit`;

  it('has no switch without the «gentle hit» upgrade', async () => {
    const { find } = await started();

    expect(find('[data-gentle]')).toBeNull();
  });

  it.each([
    ['a wide screen', false, false],
    ['a wide screen', false, true],
    ['a phone', true, false],
    ['a phone', true, true],
  ])('shows the switch of «gentle hit» on %s (on: %s)', async (_, phone, on) => {
    const { element, find, director } = await started({
      phone,
      battle: wildBattle({ gentleHit: on }, { hp: on ? 1 : 8 }),
    });

    expect(find('[data-gentle]')!.getAttribute('aria-checked')).toBe(String(on));
    expect(find(phone ? '.pg-scene [data-gentle]' : '.pg-gh [data-gentle]')).not.toBeNull();
    expect(director.message().includes('holding on with 1 HP')).toBe(on);
    expect(snapshotHtml(find('[data-gentle]')!)).toMatchSnapshot();
    expect(snapshotHtml(element.querySelector<HTMLElement>('.pg-gh')!)).toMatchSnapshot();
  });

  it('flips the switch in the middle of a battle, and asks again', async () => {
    const { find, click, http, director, fixture } = await started({
      battle: wildBattle({ gentleHit: false }, { hp: 1 }),
    });

    await click('[data-gentle]');
    const request = http.expectOne(GENTLE);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ enabled: true });
    request.flush({ enabled: true });
    await settle(fixture);

    expect(find('[data-gentle]')!.getAttribute('aria-checked')).toBe('true');
    expect(director.message()).toContain('IVYSAUR is holding on with 1 HP.');
  });

  it('puts the switch back when it could not be saved', async () => {
    const { find, click, http, fixture } = await started({
      battle: wildBattle({ gentleHit: false }),
    });
    const told = vi.spyOn(TestBed.inject(ToastService), 'error');

    await click('[data-gentle]');
    http.expectOne(GENTLE).flush('', { status: 500, statusText: 'Server Error' });
    await settle(fixture);

    expect(find('[data-gentle]')!.getAttribute('aria-checked')).toBe('false');
    expect(told).toHaveBeenCalledWith('Gentle Hit could not be changed.');
  });

  it('keeps the ball that comes back, and says so', async () => {
    const { throwBall, answer, find, director } = await started();
    const spent = vi.spyOn(director.brokeOut, 'set');

    await answer(await throwBall(), {
      events: [{ type: 'ball', ball: 'poke-ball', shakes: 1, caught: false, returned: true }],
    });

    expect(spent).toHaveBeenCalledWith({ ball: 'Poké Ball', missed: false, returned: true });
    expect(find('[data-ball-count]')!.textContent).toContain('×4');
  });

  it.each([
    [true, 'is back, and it holds it.'],
    [false, 'is back in your Bag.'],
  ])('says that a berry that was eaten has come back (holds it: %s)', async (holds, told) => {
    const { throwBall, answer, find } = await started();

    await answer(await throwBall(), {
      events: [thrown(true, 3), { type: 'end', outcome: 'CAUGHT' }],
      battle: wildBattle({ ...ENDED, outcome: 'CAUGHT' }),
      wallet: WALLET,
      berries: [{ index: 0, berry: 'sitrus-berry', left: 1, holds, returned: true }],
      caught: {
        copy: copyOf({ pokemonId: 2 }),
        quantity: 1,
        reputationGained: 11,
        heldItem: null,
        earned: EARNED,
      },
    });

    expect(find('[data-berries]')!.textContent).toContain(told);
    expect(snapshotHtml(find('[data-berries]')!)).toMatchSnapshot();
  });
});
