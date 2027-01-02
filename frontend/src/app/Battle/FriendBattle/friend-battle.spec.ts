import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { BattleEvent } from '../../models/battle.model';
import { CopyGrowth, FriendBattle, VersusView } from '../../models/friend-battle.model';
import { ALL_POKEMON_URL } from '../../services/battle.service';
import { BattleAnimationsService } from '../../shared/BattleAnimations/battle-animations.service';
import { PageLeaveService } from '../../shared/can-leave.guard';
import { CONFETTI } from '../../shared/Feedback/effects-tokens';
import { PHONE_SCREEN } from '../../shared/phone-screen';
import { CALM_MOTION, NO_MOTION } from '../../shared/reduced-motion';
import { PageClock } from '../../shared/Standby/page-clock';
import { SoundService } from '../../sound/sound.service';
import { BattleStore } from '../../store/battle.store';
import { CaptureStore } from '../../store/capture.store';
import { FriendBattleStore } from '../../store/friend-battle.store';
import { ReputationStore } from '../../store/reputation.store';
import { WalletStore } from '../../store/wallet.store';
import { memberOf, statsOf } from '../../testing/battle';
import { friendBattleOf, gainsOf } from '../../testing/friend-battle';
import { BROCK } from '../../testing/friends';
import { finishAnimations } from '../../testing/game-speed';
import { snapshotHtml } from '../../testing/html';
import { fakeLiveConnection } from '../../testing/live-trade';
import { pokemonListResponse } from '../../testing/pokemon';
import { storeSession } from '../../testing/session';
import { BattleDirector } from '../battle-director';
import { FriendBattleComponent } from './friend-battle';
import { fakeImages } from '../../testing/image';

const GROWTH: CopyGrowth = {
  copyId: 1,
  pokemonId: 2,
  evolvedFrom: 1,
  gained: 1234,
  fromLevel: 15,
  level: 16,
  experience: 20,
};

describe('FriendBattleComponent', () => {
  // As in the other battles: every pause fires on the next tick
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
    document.body.replaceChildren();
    vi.restoreAllMocks();
  });

  async function setup({ phone = false } = {}) {
    storeSession();
    const live = fakeLiveConnection();
    const confetti = { fire: vi.fn(), clear: vi.fn(), textShape: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        fakeImages({ cached: true }).provider,
        live.provider,
        { provide: CALM_MOTION, useValue: () => true },
        { provide: NO_MOTION, useValue: () => true },
        { provide: PHONE_SCREEN, useValue: () => phone },
        { provide: CONFETTI, useValue: confetti },
      ],
    });
    vi.spyOn(history, 'back').mockImplementation(() => undefined);
    const push = vi.spyOn(history, 'pushState');
    const music = vi.spyOn(TestBed.inject(SoundService), 'holdMusic');
    const store = TestBed.inject(FriendBattleStore);
    store.enter('battle');
    live.tell({ type: 'waiting', room: 'battle', mode: 'even', friend: BROCK });
    const fixture = TestBed.createComponent(FriendBattleComponent);
    document.body.appendChild(fixture.nativeElement);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    const element = fixture.nativeElement as HTMLElement;
    const director = fixture.debugElement.injector.get(BattleDirector);
    const find = <T extends HTMLElement = HTMLButtonElement>(selector: string) =>
      element.querySelector<T>(selector)!;
    const settle = async () => {
      await new Promise((resolve) => setTimeout(resolve));
      fixture.detectChanges();
    };
    /** Until what was told has been played: it waits for the player, for the friend or is over */
    const played = async (done: () => boolean) => {
      let ready = false;
      await finishAnimations(
        (async () => {
          // The first time, the catalog and the animations have to be loaded
          const end = performance.now() + 4000;
          while (!ready && performance.now() < end) {
            await new Promise((resolve) => setTimeout(resolve, 5));
            http
              .match(ALL_POKEMON_URL)
              .forEach((request) => request.flush(pokemonListResponse('bulbasaur', 'ivysaur')));
            ready = done();
          }
        })(),
      );
      expect(ready).toBe(true);
      await settle();
    };
    const tell = async (
      battle: Partial<FriendBattle>,
      view: Partial<VersusView> = {},
      done = () => !director.busy(),
    ) => {
      live.tell({ type: 'battle', ...friendBattleOf(battle, view) });
      TestBed.tick();
      await played(done);
    };
    const click = async (selector: string) => {
      find(selector).click();
      await settle();
    };
    const waiting = () => director.message() === 'Waiting for Brock…';
    const said = () => find('[data-message]').textContent!.trim();
    return {
      ...{ fixture, element, director, live, store, find, tell, click, settle, played },
      ...{ waiting, said, push, music, http },
    };
  }

  const used: BattleEvent[] = [{ type: 'move', side: 'RIVAL', move: 'tackle' }];

  it('waits for the friend, and then shows the battle with its clock and its mode', async () => {
    const { element, find, tell, music } = await setup();
    expect(find('[data-loading-message]').textContent).toContain('Waiting for Brock…');
    await tell({ events: [] });
    expect(music).toHaveBeenLastCalledWith('friend');
    expect(find('[role="timer"]').getAttribute('aria-label')).toMatch(/seconds left in the turn$/);
    expect(find('[data-mode]').textContent!.trim()).toBe('Even · vs Brock');
    expect(element.textContent).toContain('Against Brock · Even');
    // Nobody gains experience: the bar is not seen, but its place is kept
    expect(find('.mebox [data-exp]').classList).toContain('invisible');
    find('.fb-timer i').removeAttribute('style');
    find('.fb-timer').removeAttribute('aria-label');
    find('.fb-timer span').remove();
    // The scene itself is that of the other battles, and has its own
    expect(
      ['.pg-gh', '.fb-tag', '.fb-timer'].map((part) => snapshotHtml(find(part))),
    ).toMatchSnapshot();
  });

  it('keeps the own Pokémon hidden while only the friend chooses', async () => {
    const { fixture, tell, waiting } = await setup();
    await tell({ events: [] });
    const animations = fixture.debugElement.injector.get(BattleAnimationsService);
    const wait = { settled: () => Promise.resolve(), stop: vi.fn() };
    vi.spyOn(animations, 'prepareWait').mockResolvedValue(() => wait);
    const own = vi
      .spyOn(animations, 'playOwn')
      .mockImplementation(async (_id, _stage, _signal, links) => {
        links?.shown?.();
        links?.over?.();
        return true;
      });

    const dives: BattleEvent = { type: 'message', key: 'DIVED', side: 'PLAYER' };
    await tell({ version: 2, events: [dives] }, { choosing: false }, waiting);
    expect(wait.stop).not.toHaveBeenCalled();

    await tell({ version: 3, events: [{ type: 'move', side: 'PLAYER', move: 'dive' }] });
    expect(wait.stop).toHaveBeenCalled();
    expect(own.mock.calls.map(([id]) => id)).toEqual(['dive:1', 'dive:2']);
  });

  it('shows the experience in a normal battle, and the name of the friend on a phone', async () => {
    const { find, tell, live } = await setup({ phone: true });
    live.tell({ type: 'waiting', room: 'battle', mode: 'normal', friend: BROCK });
    await tell({ mode: 'normal', events: [] });
    expect(find('.mebox [data-exp]').classList).not.toContain('invisible');
    expect(find('.pg-gh').textContent).toContain('Against Brock');
  });

  it('shows the experience of the whole team too', async () => {
    const { director, fixture, element, tell } = await setup();
    await tell({ mode: 'normal', events: [] });
    const seen: number[] = [];
    const set = director.teamExperience.set.bind(director.teamExperience);
    director.teamExperience.set = (rows) => {
      if (!rows && director.teamExperience()) {
        fixture.detectChanges();
        seen.push(element.querySelectorAll('app-team-experience li').length);
      }
      set(rows);
    };
    const { player } = friendBattleOf().view;

    await tell({
      mode: 'normal',
      version: 2,
      events: [{ type: 'experience', index: 1, amount: 40, level: 14, experience: 25 }],
    });

    expect(seen).toEqual([player.members.length]);
  });

  it('shows the types, the changes of stats and the item of each one', async () => {
    const { find, tell, click, element } = await setup();
    await tell({ events: [] });
    expect(find('.mebox [data-types]').textContent).not.toBe('');
    await click('[data-stats]');
    expect(element.querySelectorAll('[data-stats-panel] [data-stat]')).toHaveLength(7);
    expect(find('[data-panel-status]')).not.toBeNull();
    expect(find('[data-panel-item]').textContent).toContain('It holds no item');
    await click('[data-segment="RIVAL"]');
    expect(find('[data-panel-item]').textContent).toContain('not been seen');
    // The clock goes on: what comes next closes it
    await tell({ version: 2, events: used });
    expect(find('[data-stats-panel]')).toBeNull();
  });

  it('tells what the items do, and lets who had an Eject Button choose who comes out', async () => {
    const { director, find, tell, click, live } = await setup();
    const { player: mine, rival: theirs } = friendBattleOf().view;
    const holding = (side: typeof mine, heldItem?: string, spentItem?: string) => ({
      ...side,
      members: side.members.map((member, index) =>
        index === side.active ? { ...member, heldItem, spentItem } : member,
      ),
    });
    await tell({ events: [] }, { player: holding(mine, 'eject-button') });
    expect(director.shown()!.rival.members[0].heldItem).toBeUndefined();

    const pokemonId = 4;
    await tell(
      {
        version: 2,
        events: [
          { type: 'item', side: 'RIVAL', pokemonId, item: 'leftovers', spent: false },
          { type: 'item', side: 'PLAYER', pokemonId, item: 'eject-button', spent: true },
        ],
      },
      {
        phase: 'REPLACING',
        player: holding(mine, undefined, 'eject-button'),
        rival: holding(theirs, 'leftovers'),
      },
    );

    const { player, rival } = director.shown()!;
    expect(player.members[player.active].spentItem).toBe('eject-button');
    expect(rival.members[rival.active].heldItem).toBe('leftovers');
    // There is no way back from choosing
    expect(find('app-team-dialog [data-close]')).toBeNull();
    await click('app-team-dialog [data-slot="1"]');
    expect(live.said).toEqual([{ type: 'act', version: 2, action: { type: 'switch', index: 1 } }]);
  });

  it('sends what is chosen once, waits for the friend and plays the turn', async () => {
    const { tell, click, find, live, said, waiting } = await setup();
    await tell({ events: [] });
    await click('[data-fight]');
    const move = find('[data-move="scratch"]');
    move.click();
    move.click();
    await click('.pg-gh');
    expect(live.said).toEqual([
      { type: 'act', version: 1, action: { type: 'move', move: 'scratch' } },
    ]);
    expect(said()).toBe('Waiting for Brock…');

    await tell({ version: 2, events: used });
    expect(find('[data-fight]').disabled).toBe(false);
    // The friend goes on alone while the player has nothing to choose
    await tell({ version: 3, events: used }, { choosing: false }, waiting);
    expect(find('[data-fight]').disabled).toBe(true);
  });

  it('asks who comes out, without a way back', async () => {
    const { tell, click, find, element, live } = await setup();
    const { player } = friendBattleOf().view;
    const team = { active: 0, members: [memberOf({ hp: 0 }), ...player.members.slice(1)] };
    await tell({ version: 4 }, { phase: 'REPLACING', player: team });
    expect(element.querySelector('app-team-dialog [data-close]')).toBeNull();
    await click('app-team-dialog [data-slot="1"]');
    expect(live.said).toEqual([{ type: 'act', version: 4, action: { type: 'switch', index: 1 } }]);
    expect(find('app-team-dialog')).toBeNull();
  });

  it('asks again for what was refused or lost in a cut, and not for what arrived', async () => {
    const { tell, click, live, played, director, waiting } = await setup();
    await tell({ events: [] });
    const choose = async () => {
      await click('[data-fight]');
      await click('[data-move="scratch"]');
      expect(waiting()).toBe(true);
    };
    await choose();
    live.tell({ type: 'error', code: 'NOT_ALLOWED' });
    TestBed.tick();
    await played(() => !director.busy());

    await choose();
    live.cut();
    await tell({ chosen: true }, {}, () => true);
    expect(waiting()).toBe(true);
    live.cut();
    await tell({ chosen: false });
    // Lost more than a turn: as the server says, without playing it
    await tell({ version: 5 }, { turn: 4 });
    expect(director.shown()!.turn).toBe(4);
  });

  it.each([
    ['WON', 'You beat Brock!'],
    ['LOST', 'You lost to Brock!'],
  ] as const)('tells who has won (%s), and goes back to the page', async (outcome, title) => {
    const { tell, find, click, store, element } = await setup();
    await tell({ events: [] });
    await tell(
      { version: 2, events: [{ type: 'end', outcome }], gains: gainsOf(outcome === 'WON') },
      { phase: 'ENDED', outcome, choosing: false },
    );
    expect(find('app-friend-result h2').textContent!.trim()).toBe(title);
    expect(
      [...element.querySelectorAll('[data-gain]')].map((cell) => cell.textContent!.trim()),
    ).toEqual(
      outcome === 'WON'
        ? ['Money+₽150', 'Reputation+40 REP', 'Wins against Brock9']
        : ['Money+₽0', 'Reputation+0 REP', 'Losses against Brock6'],
    );
    // What it gave is there too
    expect(TestBed.inject(WalletStore).balance()?.pokedollars).toBe(7374);
    expect(TestBed.inject(ReputationStore).reputation()).toEqual({
      level: 3,
      points: 87,
      next: 120,
    });
    expect(element.querySelector('[role="timer"]')).toBeNull();
    expect(snapshotHtml(find('app-friend-result'))).toMatchSnapshot();
    await click('[data-close-battle]');
    expect(store.inside()).toBe(false);
  });

  it('says that the friend gave up', async () => {
    const { tell, director } = await setup();
    const messages: string[] = [];
    const set = director.message.set.bind(director.message);
    director.message.set = (text) => (messages.push(text), set(text));
    await tell({ events: [] });
    await tell(
      {
        version: 2,
        events: [{ type: 'end', outcome: 'WON' }],
        forfeit: 'RIVAL',
        gains: gainsOf(true),
      },
      { phase: 'ENDED', outcome: 'WON', choosing: false },
    );
    expect(messages).toContain('Brock has left the battle.');
  });

  it('shows how it ended to who comes back late', async () => {
    const { tell, find } = await setup();
    await tell(
      { version: 9, mode: 'normal', gains: gainsOf(false, { pokemon: [GROWTH] }) },
      { phase: 'ENDED', outcome: 'LOST', choosing: false },
    );
    expect(find('app-friend-result h2').textContent).toContain('You lost to Brock!');
    expect(find('[data-gain="experience"]').textContent).toContain('+1,234 EXP');
    expect(TestBed.inject(WalletStore).balance()?.pokedollars).toBe(7374);
  });

  it.each([false, true])(
    'adds the experience in a normal battle, and evolves who won (phone: %s)',
    async (phone) => {
      const { tell, find, director } = await setup({ phone });
      const evolved: string[] = [];
      const set = director.evolution.set.bind(director.evolution);
      director.evolution.set = (view) => (view && evolved.push(view.toName), set(view));
      await tell({ mode: 'normal', events: [] });
      await tell(
        {
          version: 2,
          mode: 'normal',
          events: [
            {
              type: 'evolution',
              index: 0,
              from: 1,
              to: 2,
              before: statsOf(20),
              after: statsOf(30),
            },
            { type: 'end', outcome: 'WON' },
          ],
          gains: gainsOf(true, { pokemon: [GROWTH, { ...GROWTH, copyId: 2, gained: 6 }] }),
        },
        { phase: 'ENDED', outcome: 'WON', choosing: false },
      );
      expect(evolved.length).toBeGreaterThan(0);
      expect(find('[data-gain="experience"]').textContent).toContain('+1,240 EXP');
      expect(snapshotHtml(find('app-friend-result'))).toMatchSnapshot();
    },
  );

  it('takes what the battle gave when it is left before its end is seen, and only once', async () => {
    const { tell, live, fixture } = await setup();
    const settled = vi.spyOn(TestBed.inject(BattleStore), 'settle');
    await tell({ events: [] });
    live.tell({
      type: 'battle',
      ...friendBattleOf(
        { version: 2, events: [{ type: 'end', outcome: 'WON' }], gains: gainsOf(true) },
        { phase: 'ENDED', outcome: 'WON', choosing: false },
      ),
    });
    fixture.destroy();
    expect(settled).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(WalletStore).balance()?.pokedollars).toBe(7374);
  });

  it('asks for the copies again when it is left without knowing how it ended', async () => {
    const { tell, fixture } = await setup();
    const reload = vi.spyOn(TestBed.inject(CaptureStore), 'reloadCopies');
    await tell({ events: [] });
    fixture.destroy();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('is called off when it is left before it begins', async () => {
    const { find, click, element, live, store, settle } = await setup();
    find('[data-abandon]').click();
    await settle();
    expect(element.querySelector('app-leave-dialog')!.textContent).toContain(
      'The battle has not begun yet.',
    );
    await click('app-leave-dialog [data-leave]');
    expect(live.said).toEqual([{ type: 'forfeit' }]);
    expect(store.inside()).toBe(false);
  });

  it('asks before giving it up, whatever the way out', async () => {
    const { tell, click, find, element, live, settle, push } = await setup();
    await tell({ events: [] });
    const asked = async () => {
      await settle();
      expect(element.querySelector('app-leave-dialog')!.textContent).toContain(
        'If you leave now, Brock wins the battle.',
      );
      await click('app-leave-dialog [data-stay]');
      expect(element.querySelector('app-leave-dialog')).toBeNull();
    };
    find('[data-abandon]').click();
    await asked();
    find('[data-testid="friend-battle"]').dispatchEvent(new Event('cancel', { cancelable: true }));
    await asked();
    push.mockClear();
    window.dispatchEvent(new PopStateEvent('popstate'));
    // The «back» of the browser can be pressed again
    expect(push).toHaveBeenCalledTimes(1);
    await asked();
    const go = vi.fn();
    TestBed.inject(PageLeaveService).leave(go);
    await asked();
    expect(go).not.toHaveBeenCalled();
    expect(live.said).toEqual([]);

    // Giving up shows the defeat, which the server tells
    find('[data-abandon]').click();
    await settle();
    await click('app-leave-dialog [data-leave]');
    expect(live.said).toEqual([{ type: 'forfeit' }]);
  });

  it('goes where a link leads once it is given up', async () => {
    const { tell, element, find, click, live, store, settle } = await setup();
    await tell({ events: [] });
    const link = document.createElement('a');
    link.setAttribute('href', '/shop');
    find('[data-testid="friend-battle"]').append(link);
    link.click();
    await settle();
    expect(element.querySelector('app-leave-dialog')).not.toBeNull();
    expect(store.inside()).toBe(true);
    await click('app-leave-dialog [data-leave]');
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/shop'));
    expect(live.said).toEqual([{ type: 'forfeit' }]);
    expect(store.inside()).toBe(false);
  });

  it('is not asked to leave by the way back of the battle before it', async () => {
    const { fixture, element, live, store, push, settle } = await setup();
    fixture.destroy();
    store.enter('next');
    live.tell({ type: 'waiting', room: 'next', mode: 'even', friend: BROCK });
    const next = TestBed.createComponent(FriendBattleComponent);
    document.body.appendChild(next.nativeElement);
    TestBed.tick();
    push.mockClear();
    window.dispatchEvent(new PopStateEvent('popstate'));
    await settle();
    next.detectChanges();
    expect(element.querySelector('app-leave-dialog')).toBeNull();
    expect(next.nativeElement.querySelector('app-leave-dialog')).toBeNull();
    expect(push).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new PopStateEvent('popstate'));
    next.detectChanges();
    expect(next.nativeElement.querySelector('app-leave-dialog')).not.toBeNull();
  });

  it('holds the page while it is on screen', async () => {
    const { fixture } = await setup();
    const clock = TestBed.inject(PageClock);
    expect(clock.paused()).toBe(true);
    fixture.destroy();
    expect(clock.paused()).toBe(false);
  });
});
