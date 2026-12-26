import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Type } from '@angular/core';
import { loadHeldItems } from '../catalog/held-items';
import { loadWholeCatalog } from '../testing/catalog';
import { memberOf, battleOf, moveOf, statsOf } from '../testing/battle';
import { snapshotHtml } from '../testing/html';
import { BattleMoveSlot, MoveBlock } from '../models/battle.model';
import { LanguageService } from '../services/language.service';
import { AbilityBannerComponent } from './ability-banner';
import { BattleMenuComponent } from './battle-menu';
import { BattlePanelComponent } from './battle-panel';
import { BattleSayComponent } from './battle-say';
import { statRows } from './battle-view';
import { EvolutionLayerComponent } from './evolution-layer';
import { HpBoxComponent } from './hp-box';
import { ItemBannerComponent } from './item-banner';
import { MoveCardComponent } from './move-card';
import { ResultCardComponent } from './result-card';
import { StatsCardComponent } from './stats-card';
import { TeamDialogComponent } from './team-dialog';

describe('parts of the battle screen', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));
  afterEach(() => localStorage.clear());

  async function render<T>(component: Type<T>, inputs: Record<string, unknown>) {
    const fixture = TestBed.createComponent(component);
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    await fixture.whenStable();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  it('shows the numbers and the experience only in the HP box of the player', async () => {
    const own = await render(HpBoxComponent, {
      member: memberOf({ hp: 5, status: 'BURN' }),
      name: 'CHARMANDER',
      own: true,
      exp: 85,
    });
    expect(own.element.querySelector('.pg-bar.pg-rd')).not.toBeNull();
    expect(own.element.querySelector('[data-bt="hpnum"]')!.textContent).toContain('5/');
    expect(snapshotHtml(own.element)).toMatchSnapshot();

    const rival = await render(HpBoxComponent, { member: memberOf(), name: 'RATTATA' });
    expect(rival.element.querySelector('[data-bt="hpnum"]')).toBeNull();
    expect(rival.element.querySelector('.pg-chp')).not.toBeNull();
  });

  it('shows a ball for each Pokémon of a trainer, in grey the fainted ones', async () => {
    const member = memberOf({ status: 'BURN', stages: { ATTACK: 1, DEFENSE: 1, SPEED: 1 } });
    const { fixture, element } = await render(HpBoxComponent, {
      member,
      name: 'MACHOKE',
      team: [memberOf({ hp: 0 }), member, memberOf(), memberOf()],
    });
    const balls = () => element.querySelector('[data-rival-balls]');
    expect(balls()!.getAttribute('aria-label')).toBe('3 of 4 Pokémon left');
    expect([...balls()!.children].map((ball) => ball.classList.contains('pg-ko'))).toEqual([
      false,
      false,
      false,
      true,
    ]);
    // They take the place of some of the states, which are still told in the last one
    expect(element.querySelectorAll('.pg-stg')).toHaveLength(4);
    expect(snapshotHtml(element.querySelector('.pg-chp')!)).toMatchSnapshot();

    fixture.componentRef.setInput('team', null);
    await fixture.whenStable();
    expect(balls()).toBeNull();
  });

  it('hangs what the Pokémon holds from its HP box, and tells when it goes off', async () => {
    await loadHeldItems();
    const { fixture, element } = await render(HpBoxComponent, {
      member: memberOf({ heldItem: 'fire-gem' }),
      name: 'CHARMANDER',
      own: true,
    });
    const item = () => element.querySelector('[data-held-item]');
    expect(item()!.getAttribute('aria-label')).toBe('Item: Fire Gem');
    expect(item()!.classList).not.toContain('pg-on');
    expect(snapshotHtml(item() as HTMLElement)).toMatchSnapshot();

    fixture.componentRef.setInput('itemState', 'gone');
    await fixture.whenStable();
    expect(item()!.className).toBe('pg-obj pg-on pg-gone');

    fixture.componentRef.setInput('member', memberOf());
    await fixture.whenStable();
    expect(item()).toBeNull();
  });

  it('shows the first letters of the types on phones, and opens the changes of its stats', async () => {
    const member = memberOf({ types: ['fire', 'flying'] });
    const { fixture, element } = await render(HpBoxComponent, { member, name: 'CHARIZARD' });
    const types = () => element.querySelector('[data-types]')!.textContent;
    const button = element.querySelector<HTMLButtonElement>('[data-hp-stats]')!;
    const pressed = vi.fn();
    fixture.componentInstance.pressed.subscribe(pressed);
    expect(types()).toBe('FireFlying');
    button.click();
    fixture.componentRef.setInput('phone', true);
    fixture.componentRef.setInput('disabled', true);
    await fixture.whenStable();
    expect(types()).toBe('FIRFLY');
    button.click();
    expect(pressed).toHaveBeenCalledTimes(1);
  });

  it('tells the changes of stats, the status and the item of each one', async () => {
    await loadHeldItems();
    const player = memberOf({
      stages: { ATTACK: 2, SPEED: -1, ACCURACY: 1 },
      status: 'BURN',
      confused: true,
      spentItem: 'salac-berry',
    });
    const { fixture, element } = await render(BattlePanelComponent, {
      player,
      rival: memberOf(),
      playerName: 'CHARMANDER',
      rivalName: 'RATTATA',
      side: 'PLAYER',
    });
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    const row = (stat: string) =>
      element.querySelector(`[data-stat="${stat}"]`)!.getAttribute('aria-label');
    expect(row('ATTACK')).toBe('Attack: +2, ×2');
    expect(row('SPEED')).toBe('Speed: −1, ×0.67');
    expect(row('ACCURACY')).toBe('Accuracy: +1, ×1.33');
    expect(element.querySelector('[data-panel-item]')!.textContent).toContain('Already used up');
    expect(snapshotHtml(element)).toMatchSnapshot();

    element.querySelector<HTMLElement>('[data-segment="RIVAL"]')!.click();
    await fixture.whenStable();
    expect(element.querySelector('[data-panel-item]')!.textContent).toContain('not been seen');
    expect(element.querySelector('[data-panel-status]')!.textContent).toContain('No status');

    fixture.componentRef.setInput('rival', memberOf({ heldItem: 'leftovers' }));
    fixture.componentRef.setInput('phone', true);
    await fixture.whenStable();
    const item = element.querySelector('[data-panel-item]')!.textContent;
    expect(item).toContain('Leftovers');
    expect(item).not.toContain('Already');

    element.querySelector<HTMLElement>('[data-close]')!.click();
    element.querySelector('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(closed).toHaveBeenCalledTimes(2);
  });

  it('tells how each berry eaten in the battle was left', async () => {
    const params = { item: 'Sitrus Berry', name: 'Lapras', count: 2 };
    const result = {
      outcome: 'WON',
      trainer: true,
      experience: 300,
      reputation: 12,
      money: 180,
      streak: 2,
      berries: [
        { item: 'sitrus-berry', key: 'battleBerries.many', params },
        { item: 'salac-berry', key: 'battleBerries.none', params },
      ],
    };
    for (const phone of [false, true]) {
      const { element } = await render(ResultCardComponent, { result, phone });
      const berries = element.querySelector('[data-berries]')!;
      expect(berries.textContent).toContain('Lapras’s Sitrus Berry: 2 left, and it holds another.');
      expect(berries.querySelectorAll('b')).toHaveLength(2);
      expect(element.classList.contains('pg-tight')).toBe(phone);
    }
  });

  it('announces an item with its icon, its name and who holds it', async () => {
    await loadHeldItems();
    const { element } = await render(ItemBannerComponent, {
      banner: { id: 1, item: 'fire-gem', name: 'Fire Gem', holder: 'CHARMANDER' },
    });
    expect(element.textContent).toContain('CHARMANDER’s item');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('slides the banner of an ability from the side of its Pokémon', async () => {
    const { fixture, element } = await render(AbilityBannerComponent, {
      banner: { id: 1, side: 'RIVAL', name: 'EKANS', ability: 'INTIMIDATE', icon: 'ekans.gif' },
    });
    expect(element.classList).toContain('l');
    expect(element.getAttribute('aria-label')).toBe('EKANS’s INTIMIDATE ability');
    expect(snapshotHtml(element)).toMatchSnapshot();

    fixture.componentRef.setInput('banner', {
      id: 2,
      side: 'PLAYER',
      name: 'CHARMANDER',
      ability: 'BLAZE',
      icon: 'charmander.gif',
    });
    await fixture.whenStable();
    expect(element.classList).toContain('r');
  });

  it('shows what the moves have left on a Pokémon after its status, and how long it lasts', async () => {
    const member = memberOf({
      status: 'BURN',
      stages: { SPEED: -1 },
      lasting: [
        { id: 'SALT_CURE' },
        { id: 'THROAT_CHOP', turns: 2 },
        { id: 'HEAL_BLOCK', turns: 1 },
      ],
    });
    const { element, fixture } = await render(HpBoxComponent, { member, name: 'CHARMANDER' });
    const chips = () =>
      [...element.querySelectorAll('.pg-chp .pg-stg')].map((chip) => chip.textContent!.trim());
    expect(chips()).toEqual(['BRN', 'SALT', 'THR', 'HEAL', 'Spe ↓']);
    expect(element.querySelectorAll('.pg-chp .pg-stg')[1].getAttribute('aria-label')).toBe(
      'Salt Cure: it loses HP each turn',
    );
    fixture.componentRef.setInput('phone', true);
    await fixture.whenStable();
    expect(chips()).toEqual(['BRN', 'SALT', 'THR', '+2']);

    const panel = await render(BattlePanelComponent, {
      player: { ...member, status: null },
      rival: memberOf(),
      playerName: 'CHARMANDER',
      rivalName: 'RATTATA',
      side: 'PLAYER',
    });
    expect(
      [...panel.element.querySelectorAll('[data-lasting]')].map((left) =>
        left.textContent!.replace(/\s+/g, ' ').trim(),
      ),
    ).toEqual([
      'SALTSalt Cure: it loses HP each turn',
      'THRThroat Chop: no sound moves2 turns',
      'HEALHeal Block: it can’t recover HP1 turn',
    ]);
    expect(panel.element.querySelector('[data-panel-status]')!.textContent).not.toContain(
      'No status',
    );
  });

  it('tells the ability and the stats a move has changed, without the numbers of the rival', async () => {
    const catalog = await loadWholeCatalog();
    const { element, fixture } = await render(BattlePanelComponent, {
      player: memberOf({
        ability: 'intimidate',
        altered: [{ stat: 'ATTACK', from: 120, to: 95 }],
      }),
      rival: memberOf({ ability: 'simple', altered: [{ stat: 'DEFENSE' }] }),
      playerName: 'CHARMANDER',
      rivalName: 'RATTATA',
      side: 'PLAYER',
      catalog,
    });
    const told = () =>
      element.querySelector('[data-panel-changed]')?.textContent.replace(/\s+/g, ' ').trim();
    expect(told()).toBe('Ability now:IntimidateAttack120 → 95');
    fixture.componentRef.setInput('side', 'RIVAL');
    await fixture.whenStable();
    expect(told()).toBe('Ability now:SimpleDefensechanged');
    // Its place is there while either of the two has something to tell
    fixture.componentRef.setInput('rival', memberOf());
    await fixture.whenStable();
    expect(told()).toBe('With its usual Ability and stats.');
    fixture.componentRef.setInput('player', memberOf());
    await fixture.whenStable();
    expect(told()).toBeUndefined();
  });

  it('shows a chip per changed stat, beside the HP of the player and under the rival’s', async () => {
    const member = memberOf({
      status: 'PARALYSIS',
      stages: { ATTACK: 2, SPEED: -1, ACCURACY: -6, DEFENSE: 0 },
    });
    const own = await render(HpBoxComponent, { member, name: 'CHARMANDER', own: true });
    const labels = (element: HTMLElement) =>
      [...element.querySelectorAll('.pg-chp .pg-stg')].map(
        (chip) => chip.getAttribute('aria-label') ?? chip.textContent,
      );
    // The status first, then a chip per stage
    expect(labels(own.element)).toEqual([
      'Status: Paralyzed',
      'Attack +2',
      'Speed −1',
      'Accuracy −6',
    ]);
    expect(own.element.querySelector('.pg-stg.pg-up')!.textContent).toContain('↑↑');
    expect(snapshotHtml(own.element)).toMatchSnapshot();

    // The row has room for three on a phone: the rest is told as «+1»
    own.fixture.componentRef.setInput('phone', true);
    await own.fixture.whenStable();
    expect(labels(own.element)).toEqual([
      'Status: Paralyzed',
      'Attack +2',
      'Speed −1',
      'Accuracy −6',
    ]);
    expect(own.element.querySelectorAll('.pg-chp .pg-stg')).toHaveLength(4);
    expect([...own.element.querySelectorAll('.pg-chp .pg-stg')].at(-1)!.textContent).toBe('+1');

    // The row of the rival is there too, empty or not
    const rival = await render(HpBoxComponent, { member: memberOf(), name: 'EKANS', phone: true });
    expect(rival.element.querySelector('.pg-chp')).not.toBeNull();
    expect(rival.element.querySelectorAll('.pg-chp .pg-stg')).toHaveLength(0);
  });

  it('offers to fight or change, then the four moves, and to flee only if it can', async () => {
    const catalog = await loadWholeCatalog();
    const inputs = {
      menu: 'main',
      moves: memberOf().moves,
      catalog,
      language: 'en',
      canFlee: true,
    };
    const { fixture, element } = await render(BattleMenuComponent, inputs);
    expect(snapshotHtml(element)).toMatchSnapshot();

    fixture.componentRef.setInput('menu', 'moves');
    await fixture.whenStable();
    // It can still be pointed at, to see what it does
    const empty = element.querySelector<HTMLButtonElement>('[data-move="smokescreen"]')!;
    expect([empty.disabled, empty.getAttribute('aria-disabled')]).toEqual([false, 'true']);
    expect(snapshotHtml(element)).toMatchSnapshot();

    fixture.componentRef.setInput(
      'moves',
      memberOf().moves.map((move) => ({ ...move, pp: 0, disabled: true })),
    );
    await fixture.whenStable();
    // Without PP anywhere only Struggle can be picked
    expect(element.querySelector('[data-back]')).toBeNull();
    expect(element.querySelectorAll('[data-move]')).toHaveLength(1);
    expect(element.querySelector<HTMLButtonElement>('[data-move="struggle"]')!.disabled).toBe(
      false,
    );

    // The buttons of the turn stay in their place while it is played: dimmed and not clickable
    fixture.componentRef.setInput('menu', 'none');
    await fixture.whenStable();
    expect(element.querySelector<HTMLButtonElement>('[data-fight]')!.disabled).toBe(true);
    expect(element.querySelector('[data-fight]')!.classList.contains('pg-zz')).toBe(true);
  });

  it('offers Struggle when Teleport has nobody to change to', async () => {
    {
      const { fixture, element } = await render(BattleMenuComponent, {
        menu: 'moves',
        moves: [moveOf('teleport', 20, 20, true)],
        catalog: await loadWholeCatalog(),
        language: 'es',
        name: 'ABRA',
      });
      const picked: string[] = [];
      fixture.componentInstance.picked.subscribe((move) => picked.push(move));
      element.querySelectorAll<HTMLButtonElement>('[data-move]').forEach((move) => move.click());

      expect(picked).toEqual(['struggle']);
      expect(snapshotHtml(element)).toMatchSnapshot();
    }
  });

  describe('the card of a move', () => {
    beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
    afterEach(() => vi.useRealTimers());

    const pointer = (type: string, pointerType: string, timeStamp = 0) => {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true });
      Object.defineProperties(event, {
        pointerType: { value: pointerType },
        timeStamp: { value: timeStamp },
      });
      return event;
    };

    async function moves(inputs: Record<string, unknown> = {}) {
      const { fixture, element } = await render(BattleMenuComponent, {
        menu: 'moves',
        moves: memberOf().moves,
        catalog: await loadWholeCatalog(),
        language: 'en',
        phone: true,
        ...inputs,
      });
      const picked: string[] = [];
      fixture.componentInstance.picked.subscribe((move) => picked.push(move));
      const button = (move: string) =>
        element.querySelector<HTMLButtonElement>(`[data-move="${move}"]`)!;
      const card = () => {
        fixture.detectChanges();
        return element.querySelector('app-move-card');
      };
      return { fixture, element, picked, button, card };
    }

    it('comes up when a move is held down, and letting it go never uses the move', async () => {
      const { picked, button, card } = await moves();
      const ember = button('ember');

      ember.dispatchEvent(pointer('pointerdown', 'touch'));
      vi.advanceTimersByTime(349);
      expect(card()).toBeNull();
      vi.advanceTimersByTime(1);
      expect(card()!.textContent).toContain('Ember');
      expect(ember.getAttribute('aria-describedby')).toBe(card()!.id);
      vi.advanceTimersByTime(5000);

      ember.dispatchEvent(pointer('pointerup', 'touch', 5350));
      expect(card()).toBeNull();
      // The browser may send it all the same
      ember.click();
      expect(picked).toEqual([]);

      // The next one is a press of its own
      ember.dispatchEvent(pointer('pointerdown', 'touch', 6000));
      ember.dispatchEvent(pointer('pointerup', 'touch', 6080));
      ember.click();
      expect(picked).toEqual(['ember']);
    });

    it('uses the move with a short touch, without the card', async () => {
      const { picked, button, card } = await moves();
      button('growl').dispatchEvent(pointer('pointerdown', 'touch', 100));
      vi.advanceTimersByTime(200);
      button('growl').dispatchEvent(pointer('pointerup', 'touch', 300));
      button('growl').click();
      vi.advanceTimersByTime(1000);

      expect(picked).toEqual(['growl']);
      expect(card()).toBeNull();
    });

    it('counts a long press although the page was too busy to show the card', async () => {
      const { picked, button } = await moves();
      button('growl').dispatchEvent(pointer('pointerdown', 'touch', 100));
      button('growl').dispatchEvent(pointer('pointerup', 'touch', 460));
      button('growl').click();
      expect(picked).toEqual([]);
    });

    it('forgets a long press that brought no click, and one that slid away', async () => {
      const { picked, button, card } = await moves();
      button('growl').dispatchEvent(pointer('pointerdown', 'touch', 0));
      vi.advanceTimersByTime(400);
      button('growl').dispatchEvent(pointer('pointerup', 'touch', 400));
      vi.advanceTimersByTime(400);
      // As with the keyboard, which presses nothing
      button('growl').click();
      expect(picked).toEqual(['growl']);

      button('growl').dispatchEvent(pointer('pointerdown', 'touch', 0));
      button('growl').dispatchEvent(pointer('pointerleave', 'touch', 100));
      vi.advanceTimersByTime(1000);
      expect(card()).toBeNull();
    });

    it('is seen with the mouse over a move, and the click uses it however long it is', async () => {
      const { fixture, picked, button } = await moves({ phone: false });
      const menu = fixture.componentInstance;
      button('ember').dispatchEvent(pointer('pointermove', 'touch'));
      expect(menu.viewed()).toBeNull();
      button('ember').dispatchEvent(pointer('pointermove', 'mouse'));
      expect(menu.viewed()).toBe('ember');
      button('ember').dispatchEvent(pointer('pointerleave', 'mouse'));
      expect(menu.viewed()).toBeNull();

      button('ember').dispatchEvent(pointer('pointermove', 'mouse'));
      button('ember').dispatchEvent(pointer('pointerdown', 'mouse', 0));
      vi.advanceTimersByTime(900);
      button('ember').dispatchEvent(pointer('pointerup', 'mouse', 900));
      button('ember').click();
      expect(picked).toEqual(['ember']);
      expect(menu.viewed()).toBeNull();
    });

    it('is seen with the keyboard, and goes away with the moves', async () => {
      const { fixture, button, card } = await moves();
      const matches = vi.spyOn(HTMLElement.prototype, 'matches').mockReturnValue(false);
      button('ember').dispatchEvent(new FocusEvent('focus'));
      expect(card()).toBeNull();
      matches.mockReturnValue(true);
      button('ember').dispatchEvent(new FocusEvent('focus'));
      expect(card()).not.toBeNull();
      button('ember').dispatchEvent(new FocusEvent('blur'));
      expect(card()).toBeNull();

      button('ember').dispatchEvent(new FocusEvent('focus'));
      fixture.componentRef.setInput('menu', 'none');
      expect(card()).toBeNull();
      expect(fixture.componentInstance.viewed()).toBeNull();
    });

    it('is seen for a move that cannot be used, which stays so', async () => {
      const blocked = memberOf().moves.map((move) =>
        move.id === 'growl'
          ? { ...move, disabled: true, block: { reason: 'TAUNTED' as const, turns: 2 } }
          : move,
      );
      const { element, picked, button, card } = await moves({ moves: blocked });
      for (const move of ['growl', 'smokescreen']) {
        button(move).dispatchEvent(pointer('pointerdown', 'touch', 0));
        vi.advanceTimersByTime(350);
        expect(card()).not.toBeNull();
        button(move).dispatchEvent(pointer('pointerup', 'touch', 350));
        vi.advanceTimersByTime(400);
        button(move).click();
      }
      expect(picked).toEqual([]);
      expect(button('growl').textContent).toContain('Blocked');
      expect(button('growl').getAttribute('aria-label')).toBe(
        'GROWL, Normal type, PP 40 of 40. Blocked',
      );
      const menu = button('growl').dispatchEvent(pointer('contextmenu', 'touch'));
      expect(menu).toBe(false);
      expect(snapshotHtml(element)).toMatchSnapshot();
    });
  });

  it('tells what a move does, also Struggle', async () => {
    const inputs = { moves: memberOf().moves, catalog: await loadWholeCatalog(), language: 'es' };
    const { fixture, element } = await render(MoveCardComponent, { ...inputs, move: 'ember' });
    expect(snapshotHtml(element)).toMatchSnapshot();
    expect(element.classList).not.toContain('pg-ficm');

    fixture.componentRef.setInput('move', 'struggle');
    fixture.componentRef.setInput('language', 'en');
    fixture.componentRef.setInput('phone', true);
    await fixture.whenStable();
    expect(element.classList).toContain('pg-ficm');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('tells why some moves are blocked and for how long', async () => {
    const [scratch, growl, ember] = memberOf().moves;
    const block = (move: BattleMoveSlot, block: MoveBlock) => ({ ...move, disabled: true, block });
    const { fixture, element } = await render(BattleSayComponent, {
      message: '¿Qué debería hacer CHARIZARD?',
      menu: 'moves',
      moves: [scratch, growl, ember],
      catalog: await loadWholeCatalog(),
      language: 'es',
      name: 'CHARIZARD',
    });
    TestBed.inject(LanguageService).use('es');
    await TestBed.inject(LanguageService).ready();
    const said = async (moves: BattleMoveSlot[]) => {
      fixture.componentRef.setInput('moves', moves);
      await fixture.whenStable();
      return element.querySelector('span')!.textContent!.trim();
    };
    expect(await said([scratch, growl])).toContain('Pasa el ratón por un ataque');
    fixture.componentRef.setInput('phone', true);
    expect(await said([scratch, growl])).toContain('Mantén pulsado un ataque');
    expect(await said([scratch, block(ember, { reason: 'DISABLED', turns: 3 })])).toBe(
      'Ascuas está anulado durante 3 turnos.',
    );
    expect(await said([scratch, block(growl, { reason: 'TAUNTED', turns: 1 })])).toBe(
      'No puede usar ataques de estado durante 1 turno.',
    );
    const encored = { reason: 'ENCORED' as const, turns: 2, move: 'scratch' };
    expect(await said([scratch, block(growl, encored), block(ember, encored)])).toBe(
      'CHARIZARD solo puede usar Arañazo durante 2 turnos.',
    );
    expect(
      await said([
        block(scratch, { reason: 'SEALED' }),
        block(growl, { reason: 'TAUNTED', turns: 2 }),
      ]),
    ).toBe(
      'No puede usar ataques de estado durante 2 turnos. CHARIZARD no puede usar los ataques que también conoce el rival.',
    );
    expect(snapshotHtml(element)).toMatchSnapshot();
    const tied = { reason: 'CHOICE' as const, move: 'scratch' };
    expect(await said([scratch, block(growl, tied), block(ember, tied)])).toBe(
      'CHARIZARD solo puede usar Arañazo mientras lleve su objeto Elección.',
    );
    expect(await said([scratch, block(growl, { reason: 'VEST' })])).toBe(
      'CHARIZARD no puede usar ataques de estado con su Chaleco Asalto.',
    );

    expect(
      await said([
        block(scratch, { reason: 'RECENT' }),
        block(growl, { reason: 'SILENCED', turns: 2 }),
        block(ember, { reason: 'HEALING', turns: 1 }),
        block(ember, { reason: 'TORMENTED' }),
      ]),
    ).toBe(
      'Arañazo no puede usarse dos veces seguidas. CHARIZARD no puede usar ataques de sonido durante 2 turnos. CHARIZARD no puede usar ataques que recuperan PS durante 1 turno. CHARIZARD no puede usar Ascuas dos veces seguidas por Tormento.',
    );

    // The card takes the place of all that on a wide screen, and nothing of it is there after
    fixture.componentRef.setInput('viewed', 'growl');
    await fixture.whenStable();
    expect(element.querySelector('app-move-card')).toBeNull();
    fixture.componentRef.setInput('phone', false);
    await fixture.whenStable();
    expect(element.querySelector('app-move-card')!.textContent).toContain('Gruñido');
    fixture.componentRef.setInput('menu', 'none');
    await fixture.whenStable();
    expect(element.textContent!.trim()).toBe('¿Qué debería hacer CHARIZARD?');
  });

  it('does not let a trapped Pokémon be changed', async () => {
    const { element } = await render(BattleMenuComponent, {
      menu: 'main',
      moves: memberOf().moves,
      catalog: null,
      language: 'en',
      trapped: true,
    });

    expect(element.querySelector<HTMLButtonElement>('[data-party]')!.disabled).toBe(true);
    expect(element.querySelector<HTMLButtonElement>('[data-fight]')!.disabled).toBe(false);
  });

  it('lets only a Pokémon that can fight be sent out', async () => {
    const { fixture, element } = await render(TeamDialogComponent, {
      team: battleOf().player,
      names: ['CHARMANDER', 'PIKACHU', 'BULBASAUR'],
    });
    const picked: number[] = [];
    fixture.componentInstance.picked.subscribe((index) => picked.push(index));
    element.querySelectorAll<HTMLButtonElement>('[data-slot]').forEach((slot) => slot.click());

    expect(picked).toEqual([1]);
    expect(snapshotHtml(element)).toMatchSnapshot();
    // Six places, taken or not
    expect(
      element.querySelectorAll('[data-slot]').length + element.querySelectorAll('.pg-vac').length,
    ).toBe(6);

    fixture.componentRef.setInput('closable', false);
    await fixture.whenStable();
    expect(element.querySelector('[data-close]')).toBeNull();

    fixture.componentRef.setInput('teleporting', 'ABRA');
    fixture.componentRef.setInput('team', {
      ...fixture.componentInstance.team(),
      leavingWith: 'teleport',
    });
    await fixture.whenStable();
    expect(snapshotHtml(element.querySelector('p')!)).toMatchSnapshot();
  });

  it('tells each stat from before to after, only the new one on phones', async () => {
    const stats = {
      kind: 'level',
      title: '¡Nivel 16!',
      subtitle: 'CHARMANDER: stats que suben',
      rows: statRows(statsOf(20), statsOf(22)),
    };
    const { fixture, element } = await render(StatsCardComponent, { stats });
    expect(snapshotHtml(element)).toMatchSnapshot();

    fixture.componentRef.setInput('phone', true);
    fixture.componentRef.setInput('stats', { ...stats, kind: 'evolution' });
    await fixture.whenStable();
    expect(element.classList.contains('pg-out')).toBe(true);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('shows the series of the Arcade, and ends it back to the Arcade', async () => {
    const result = {
      outcome: 'WON',
      trainer: false,
      experience: 100,
      reputation: 15,
      money: 0,
      streak: 0,
      runWins: 3,
    };
    const { element } = await render(ResultCardComponent, { result });
    expect(element.querySelector('[data-run]')!.textContent).toContain('×3');
    expect(snapshotHtml(element)).toMatchSnapshot();

    const ending = await render(ResultCardComponent, {
      result,
      ending: 'next',
      ready: true,
      story: false,
    });
    expect(ending.element.querySelector('[data-again]')!.textContent).toContain('Next battle');
    expect(ending.element.querySelector('[data-story]')).toBeNull();
    ending.fixture.componentRef.setInput('ending', 'arcade');
    await ending.fixture.whenStable();
    expect(ending.element.querySelector('[data-again]')).toBeNull();
    expect(ending.element.querySelector('[data-leave]')!.textContent).toContain('Back to Arcade');

    // The buttons wait, dimmed, until what the battle gave has been told
    ending.fixture.componentRef.setInput('ready', false);
    await ending.fixture.whenStable();
    expect(ending.element.querySelector<HTMLButtonElement>('[data-leave]')!.disabled).toBe(true);
  });

  it('counts the wins for the rare item in the place of the streak, only when told', async () => {
    const result = {
      outcome: 'WON',
      trainer: true,
      experience: 300,
      reputation: 12,
      money: 180,
      streak: 3,
      rare: { wins: 7, of: 10 },
    };
    const { element, fixture } = await render(ResultCardComponent, { result });
    const cell = () =>
      element.querySelector('[data-rare]')!.textContent!.replace(/\s+/g, ' ').trim();
    expect(cell()).toContain('7 / 10 wins');
    expect(element.textContent).not.toContain('×3');
    expect(snapshotHtml(element)).toMatchSnapshot();

    fixture.componentRef.setInput('phone', true);
    await fixture.whenStable();
    expect(cell()).toMatch(/7 \/ 10$/);
  });

  it('tells in a zone the extra of the streak, next to the wins for the rare item', async () => {
    const result = {
      outcome: 'WON',
      trainer: true,
      experience: 300,
      reputation: 12,
      money: 180,
      streak: 3,
    };
    const { element, fixture } = await render(ResultCardComponent, {
      result,
      ending: 'next',
      inZone: true,
      streakBonus: 15,
      ready: true,
    });
    const text = (selector: string) =>
      element.querySelector(selector)!.textContent!.replace(/\s+/g, ' ').trim();
    const cells = () =>
      [...element.querySelectorAll('.pg-well')].map((cell) =>
        cell.textContent!.replace(/\s+/g, ' ').trim(),
      );
    expect(cells()).toEqual(['Experience+300', 'Reputation+12', 'Money+₽180', 'Streak ×3+15% ₽']);
    expect(text('[data-again]')).toBe('Next battle');
    expect(text('[data-story]')).toBe('Change zone');
    expect(element.querySelector('[data-story]')!.getAttribute('href')).toBe('/battles/trainers');
    expect(snapshotHtml(element)).toMatchSnapshot();

    fixture.componentRef.setInput('phone', true);
    fixture.componentRef.setInput('result', { ...result, rare: { wins: 7, of: 10 } });
    await fixture.whenStable();
    expect(cells().slice(3)).toEqual(['Streak ×3+15% ₽', 'Guaranteed rare7 / 10']);
    expect(text('[data-again]')).toBe('Next');
    expect(snapshotHtml(element)).toMatchSnapshot();

    fixture.componentRef.setInput('ending', 'again');
    await fixture.whenStable();
    expect(text('[data-again]')).toBe('Another battle');
  });

  it('gives money and streak only against a trainer', async () => {
    const result = {
      outcome: 'WON',
      trainer: true,
      experience: 100,
      reputation: 15,
      money: 14,
      streak: 3,
    };
    const { fixture, element } = await render(ResultCardComponent, { result });
    expect(snapshotHtml(element)).toMatchSnapshot();

    fixture.componentRef.setInput('result', { ...result, outcome: 'LOST', trainer: false });
    await fixture.whenStable();
    expect(element.querySelector('[data-money]')).toBeNull();
    expect(element.querySelector('[data-reputation]')).toBeNull();
  });

  it('shows the new species once revealed', async () => {
    const evolution = {
      from: 'from.gif',
      to: 'to.gif',
      done: false,
      fromName: 'CHARMANDER',
      toName: 'CHARMELEON',
    };
    const { fixture, element } = await render(EvolutionLayerComponent, { evolution });
    expect(snapshotHtml(element)).toMatchSnapshot();

    fixture.componentRef.setInput('evolution', { ...evolution, done: true });
    await fixture.whenStable();
    expect(element.querySelector<HTMLElement>('[data-bt="evoB"]')!.style.opacity).toBe('1');
  });
});
