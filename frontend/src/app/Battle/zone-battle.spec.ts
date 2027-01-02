import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { Battle } from '../models/battle.model';
import { ALL_POKEMON_URL, BATTLES_URL } from '../services/battle.service';
import { INVENTORY_URL } from '../services/inventory.service';
import { CONFETTI } from '../shared/Feedback/effects-tokens';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { CALM_MOTION, NO_MOTION } from '../shared/reduced-motion';
import { battleOf, memberOf } from '../testing/battle';
import { finishAnimations } from '../testing/game-speed';
import { snapshotHtml } from '../testing/html';
import { inventoryOf } from '../testing/inventory';
import { pokemonListResponse } from '../testing/pokemon';
import { ASH_SESSION, storeSession } from '../testing/session';
import { BattleComponent } from './battle.component';
import { ONGOING_KEY } from './ongoing-battle';
import { BattleDirector } from './battle-director';
import { BattleThrow } from './battle-throw';
import { fakeImages } from '../testing/image';

const TURN = `${BATTLES_URL}/7/turn`;
const COAST: Partial<Battle> = {
  zone: 'costa',
  zoneLevels: { min: 18, max: 26 },
  trainer: 'BLACK_BELT',
  streak: 2,
  streakBonus: 10,
};
const WILD: Partial<Battle> = {
  ...COAST,
  mode: 'wild',
  trainer: null,
  canFlee: true,
  streak: 0,
  streakBonus: 0,
  rival: { active: 0, members: [memberOf({ pokemonId: 2, level: 22, moves: [] })] },
};

describe('BattleComponent in a zone', () => {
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

  function setup(query: Record<string, string>, phone = false) {
    storeSession(ASH_SESSION);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        fakeImages({ cached: true }).provider,
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(query) } },
        },
        { provide: CALM_MOTION, useValue: () => true },
        { provide: NO_MOTION, useValue: () => true },
        { provide: PHONE_SCREEN, useValue: () => phone },
        { provide: CONFETTI, useValue: { fire: vi.fn(), clear: vi.fn(), textShape: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(BattleComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    const element = fixture.nativeElement as HTMLElement;
    const director = fixture.debugElement.injector.get(BattleDirector);
    const go = vi.fn().mockResolvedValue(true);
    TestBed.inject(Router).navigateByUrl = go;
    const find = <T extends HTMLElement>(selector: string) => element.querySelector<T>(selector);
    const play = async () => {
      await finishAnimations(
        (async () => {
          do {
            await new Promise((resolve) => setTimeout(resolve, 20));
            // Whoever is fought waits for the player before the battle
            director.proceed();
          } while (director.busy());
        })(),
      );
      await settle(fixture);
    };
    const names = () =>
      http.expectOne(ALL_POKEMON_URL).flush(pokemonListResponse('bulbasaur', 'ivysaur'));
    const click = async (selector: string) => {
      find(selector)!.click();
      await settle(fixture);
    };
    const refused = async (status: number, code: string) => {
      http.expectOne(BATTLES_URL).flush({ code }, { status, statusText: 'No' });
      names();
      await settle(fixture);
      await settle(fixture);
    };
    /** Ends the battle with a move, which leaves it as [changes] say */
    const finish = async (changes: Partial<Battle>, extra = {}) => {
      await click('[data-fight]');
      await click('[data-move="scratch"]');
      http.expectOne(TURN).flush({
        events: [{ type: 'rewards', reputation: 15, money: 33 }],
        battle: battleOf({ version: 2, phase: 'ENDED', ...changes }),
        wallet: { pokedollars: 33, shinyTokens: 0 },
        ...extra,
      });
      await play();
    };
    return { fixture, http, element, director, find, play, names, click, refused, finish, go };
  }

  async function started(query: Record<string, string>, battle: Partial<Battle>, phone = false) {
    const screen = setup(query, phone);
    const start = screen.http.expectOne(BATTLES_URL);
    expect(start.request.body).toEqual(query);
    // The background is there from the first moment
    expect(screen.find('[data-bt="scene"]')!.classList).toContain(`pg-${query['zone']}`);
    start.flush(battleOf(battle));
    screen.names();
    if (query['mode'] === 'wild') {
      screen.http
        .expectOne(INVENTORY_URL)
        .flush(inventoryOf({ pokeballs: [{ id: 'poke-ball', quantity: 3 }] }));
    }
    await screen.play();
    return screen;
  }

  const coast = { mode: 'story', zone: 'costa' };
  const subtitle = (element: HTMLElement) => element.querySelector('.pg-gh p')!.textContent!.trim();

  it('has the background and the name of the zone, also on a phone', async () => {
    const { element } = await started(coast, COAST);
    expect(subtitle(element)).toMatch(/BLACK BELT · Coast · Streak ×2$/);

    TestBed.resetTestingModule();
    const phone = await started(coast, COAST, true);
    expect(subtitle(phone.element)).toBe('Black Belt · Coast · Streak ×2');
    expect(phone.find('[data-testid="back"]')!.getAttribute('href')).toBe('/battles/trainers');
  });

  it('jumps to the new streak with its extra and goes on in the same zone', async () => {
    const { finish, director, find, click, http } = await started(coast, COAST);
    const seen: string[] = [];
    const set = director.result.set.bind(director.result);
    director.result.set = (result) => {
      set(result);
      TestBed.tick();
      seen.push(find('[data-bt="racha"]')?.closest('.pg-well')?.textContent?.trim() ?? '');
    };

    await finish({ ...COAST, outcome: 'WON', streak: 3, streakBonus: 15 });

    const told = seen.filter(Boolean).map((text) => text.replace(/\s+/g, ' '));
    expect([...new Set(told)]).toEqual(['Streak ×2+10% ₽', 'Streak ×3+15% ₽']);
    expect(find('[data-story]')!.getAttribute('href')).toBe('/battles/trainers');
    expect(find('[data-again]')!.textContent).toContain('Next battle');
    await click('[data-again]');
    expect(http.expectOne(BATTLES_URL).request.body).toEqual(coast);
  });

  it.each([false, true])(
    'tells the multiplied reputation and, on reaching a tier, the little tag (phone: %s)',
    async (phone) => {
      const { finish, find, director } = await started(coast, COAST, phone);
      // The tag goes away by itself, so it is read as soon as the result is on screen
      let pill: { label: string | null; html: string } | null = null;
      const set = director.result.set.bind(director.result);
      director.result.set = (result) => {
        set(result);
        TestBed.tick();
        TestBed.tick();
        const shown = find('[data-tier-pill]');
        pill ??= shown && { label: shown.getAttribute('aria-label'), html: snapshotHtml(shown) };
      };

      await finish(
        { ...COAST, outcome: 'WON', streak: 3, streakBonus: 15 },
        { reputationBoost: { multiplier: 20, streak: 3, tierUp: true } },
      );

      expect(find('[data-reputation]')!.textContent!.replace(/\s+/g, ' ')).toContain(
        'Reputation ×2',
      );
      expect(pill).toMatchObject({ label: 'Streak of 3: reputation times 2' });
      expect(pill).toMatchSnapshot();
      expect(snapshotHtml(find('[data-reputation]')!)).toMatchSnapshot();
    },
  );

  it('says the multiplier but no tag when the tier is the same', async () => {
    const { finish, find } = await started(coast, COAST);

    await finish(
      { ...COAST, outcome: 'WON', streak: 4, streakBonus: 20 },
      { reputationBoost: { multiplier: 20, streak: 4, tierUp: false } },
    );

    expect(find('[data-reputation] [data-boost]')!.textContent).toBe('×2');
    expect(find('[data-tier-pill]')).toBeNull();
  });

  it('tells a defeat with the streak lost, still in the zone', async () => {
    const { finish, find } = await started(coast, COAST);

    await finish({ ...COAST, outcome: 'LOST', streak: 0, streakBonus: 0 });

    expect(find('app-result-card')!.textContent!.replace(/\s+/g, ' ')).toContain('Streak ×0+0% ₽');
    expect(find('[data-again]')!.textContent).toContain('Another battle');
    expect(find('[data-story]')!.textContent).toContain('Change zone');
  });

  it('tells the levels of the zone against a wild one, also with a ball in the hand', async () => {
    const { element, find, click, fixture, finish, http } = await started(
      { mode: 'wild', zone: 'costa' },
      WILD,
    );
    expect(subtitle(element)).toBe('Coast · Lv. 18 to 26');

    await click('[data-balls]');
    await click('[data-ball="poke-ball"]');
    const throwing = find('app-circle-catch')!;
    expect(subtitle(throwing)).toBe('Coast · Lv. 18 to 26');
    expect(throwing.querySelector('[data-bt="scene"]')!.classList).toContain('pg-costa');
    fixture.debugElement.injector.get(BattleThrow).stop();
    await settle(fixture);

    await finish({ ...WILD, outcome: 'WON' });
    expect(find('[data-exit]')!.getAttribute('href')).toBe('/battles/wild');
    await click('[data-again]');
    expect(http.expectOne(BATTLES_URL).request.body).toEqual({ mode: 'wild', zone: 'costa' });
  });

  it('has no streak in a wild battle that is lost', async () => {
    const { finish, find } = await started({ mode: 'wild', zone: 'costa' }, WILD);

    await finish({ ...WILD, outcome: 'LOST' });

    expect(find('app-result-card')!.textContent).not.toContain('Streak');
    expect(find('[data-story]')!.getAttribute('href')).toBe('/battles/wild');
  });

  it('goes back to the zones of the tall grass once it has fled', async () => {
    const { click, http, play, go } = await started({ mode: 'wild', zone: 'costa' }, WILD);

    await click('[data-flee]');
    http.expectOne(TURN).flush({
      events: [{ type: 'end', outcome: 'FLED' }],
      battle: battleOf({ ...WILD, version: 2, phase: 'ENDED', outcome: 'FLED' }),
      wallet: { pokedollars: 0, shinyTokens: 0 },
    });
    await play();

    expect(go).toHaveBeenCalledWith('/battles/wild');
  });

  it('goes on in its zone after a reload', async () => {
    sessionStorage.setItem(ONGOING_KEY, JSON.stringify({ ...coast, gained: 5 }));
    const { http, names, play, element, find } = setup(coast);
    http.expectOne(`${BATTLES_URL}/current?mode=story`).flush(battleOf(COAST));
    names();
    await play();

    expect(find('[data-bt="scene"]')!.classList).toContain('pg-costa');
    expect(subtitle(element)).toContain('Coast');
    expect(JSON.parse(sessionStorage.getItem(ONGOING_KEY)!)).toEqual({ ...coast, gained: 5 });
  });

  it('explains a closed zone and keeps what was being played in another one', async () => {
    const before = JSON.stringify({ mode: 'story', zone: 'pradera', gained: 5 });
    sessionStorage.setItem(ONGOING_KEY, before);
    const { fixture, refused, find } = setup({ mode: 'story', zone: 'dragon' });
    await refused(409, 'ZONE_CLOSED');

    expect(find('[data-zone-closed]')!.textContent).toContain('This zone is still closed.');
    expect(find('[data-zones]')!.getAttribute('href')).toBe('/battles/trainers');
    expect(find('[data-error]')).toBeNull();
    fixture.destroy();
    expect(sessionStorage.getItem(ONGOING_KEY)).toBe(before);
  });

  it('says when there is no such zone, on the usual background', async () => {
    const { refused, find } = setup({ mode: 'wild', zone: 'jungla' });
    await refused(400, 'NO_ZONE');

    expect(find('[data-zone-closed]')!.textContent).toContain('There is no such zone.');
    expect(find('[data-zones]')!.getAttribute('href')).toBe('/battles/wild');
    expect(find('[data-bt="scene"]')!.classList).toContain('pg-com');
  });

  it('has no zones in the Arcade', () => {
    const { http, find } = setup({ mode: 'arcade', zone: 'costa' });

    expect(http.expectOne(BATTLES_URL).request.body).toEqual({ mode: 'arcade' });
    expect(find('[data-bt="scene"]')!.classList).toContain('pg-com');
  });
});
