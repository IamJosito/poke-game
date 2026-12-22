import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Type } from '@angular/core';
import { loadCatalog } from '../catalog/pokedex-catalog';
import { memberOf, battleOf, moveOf, statsOf } from '../testing/battle';
import { snapshotHtml } from '../testing/html';
import { AbilityBannerComponent } from './ability-banner';
import { BattleMenuComponent } from './battle-menu';
import { statRows } from './battle-view';
import { EvolutionLayerComponent } from './evolution-layer';
import { HpBoxComponent } from './hp-box';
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
    const catalog = await loadCatalog();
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
    expect(element.querySelector<HTMLButtonElement>('[data-move="smokescreen"]')!.disabled).toBe(
      true,
    );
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
        catalog: await loadCatalog(),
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
