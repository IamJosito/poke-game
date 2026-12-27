import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Battle } from '../models/battle.model';
import { ALL_POKEMON_URL, BATTLES_URL } from '../services/battle.service';
import { LanguageService } from '../services/language.service';
import { CONFETTI } from '../shared/Feedback/effects-tokens';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { CALM_MOTION, NO_MOTION } from '../shared/reduced-motion';
import { battleOf } from '../testing/battle';
import { finishAnimations } from '../testing/game-speed';
import { snapshotHtml } from '../testing/html';
import { pokemonListResponse } from '../testing/pokemon';
import { ASH_SESSION, storeSession } from '../testing/session';
import { BattleComponent } from './battle.component';
import { ONGOING_KEY } from './ongoing-battle';
import { BattleDirector } from './battle-director';
import { TrainerIntroComponent } from './trainer-intro';
import { presentationOf, TrainerPresentation, trainerText } from './trainer-presentation';
import { fakeImages } from '../testing/image';

const LEADER: TrainerPresentation = {
  name: 'MISTY',
  sprite: '/misty.png',
  detail: 'Leader · Badge 2',
  pokemon: 6,
  levels: { min: 18, max: 21 },
  type: 'water',
  phrase: 'Leader MISTY wants to battle!',
  scene: 'pg-gimnasio',
};

describe('TrainerIntroComponent', () => {
  function show(trainer: TrainerPresentation, phone = false) {
    const fixture = TestBed.createComponent(TrainerIntroComponent);
    fixture.componentRef.setInput('trainer', trainer);
    fixture.componentRef.setInput('phone', phone);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows whoever it is given, with their type and levels', () => {
    expect(snapshotHtml(show(LEADER))).toMatchSnapshot();
    expect(snapshotHtml(show(LEADER, true))).toMatchSnapshot();
  });

  it('tells a single level when they are all the same', () => {
    const levels = show({ ...LEADER, levels: { min: 50, max: 50 } }).querySelector(
      '[data-trainer-levels]',
    );

    expect(levels!.textContent).toBe('Lv. 50');
  });

  it('keeps the place of the levels only where the rest would move without it', () => {
    const plain = { ...LEADER, levels: undefined, type: undefined };

    for (const phone of [false, true]) {
      const element = show(plain, phone);
      expect(element.querySelector('[data-trainer-levels]')).toBeNull();
      expect(!!element.querySelector('.ti-levels')).toBe(!phone);
    }
  });
});

describe('presentationOf', () => {
  const present = (changes: Partial<Battle>) =>
    presentationOf(battleOf(changes), TestBed.inject(LanguageService));

  beforeEach(() => TestBed.configureTestingModule({ providers: [provideHttpClient()] }));

  it('introduces each class of trainer of the story', () => {
    const trainers = (
      [
        ['YOUNGSTER', 'EASY'],
        ['BUG_CATCHER', 'NORMAL'],
        ['HIKER', 'HARD'],
        ['VETERAN', 'VERY_HARD'],
      ] as const
    ).map(([trainer, difficulty]) => present({ trainer, difficulty }));

    expect(trainers).toMatchSnapshot();
  });

  it('introduces those of a zone with its background, its levels and how hard it is', () => {
    const presented = present({
      trainer: 'YOUNGSTER',
      zone: 'cueva',
      zoneLevels: { min: 27, max: 35 },
      difficulty: 'NORMAL',
    });

    expect(presented).toMatchObject({
      name: 'YOUNGSTER',
      detail: 'Normal difficulty',
      levels: { min: 27, max: 35 },
      scene: 'pg-cueva',
    });
  });

  it('calls each expert by the one that is drawn, also in Spanish', () => {
    // The id of the battle picks the sprite
    const expert = (id: number) => battleOf({ id, trainer: 'EXPERT' });
    const spanish = {
      language: () => 'es',
      translate: (key: string, params?: { trainer: string }) => `${key} ${params?.trainer ?? ''}`,
    } as unknown as LanguageService;
    const told = [2, 3].map((id) => {
      const { name, sprite, phrase } = presentationOf(expert(id), spanish)!;
      return { name, sprite, phrase, beaten: trainerText(expert(id), 'beaten') };
    });

    expect(told).toContainEqual({
      name: 'ANCIANO',
      sprite: expect.stringContaining('expert-gen6'),
      phrase: 'battle.challenge ANCIANO',
      beaten: 'battle.beaten',
    });
    expect(told).toContainEqual({
      name: 'ANCIANA',
      sprite: expect.stringContaining('expertf-gen6'),
      phrase: 'battleWoman.challenge ANCIANA',
      beaten: 'battleWoman.beaten',
    });
  });

  it('introduces a gym leader by their name, with their medal, their type and their levels', () => {
    expect(
      present({
        mode: 'gym',
        trainer: 'GYM_LEADER',
        leader: 'misty',
        medal: 2,
        difficulty: 'BOSS',
      }),
    ).toEqual({
      name: 'MISTY',
      sprite: '/assets/trainers/misty.png',
      under: 3,
      detail: 'Leader · Badge 2',
      pokemon: 2,
      levels: { min: 11, max: 12 },
      type: 'water',
      phrase: 'Misty challenges you!',
      action: 'battle.toBattle',
      scene: 'pg-gimnasio',
    });
    // They are two
    expect(present({ trainer: 'GYM_LEADER', leader: 'tate-liza', medal: 7 })!.phrase).toBe(
      'Tate & Liza challenge you!',
    );
  });

  it('introduces nobody without a sprite, nor a wild one or a friend', () => {
    expect(present({ trainer: 'RIVAL' })).toBeNull();
    expect(present({ trainer: null })).toBeNull();
    expect(present({ trainer: undefined, friend: 'misty' })).toBeNull();
  });
});

describe('BattleComponent with a trainer', () => {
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
  });

  const pause = () => new Promise((resolve) => setTimeout(resolve));

  /** Runs the animations until `done` */
  async function until(fixture: ComponentFixture<BattleComponent>, done: () => boolean) {
    await finishAnimations(
      (async () => {
        for (let tries = 0; !done() && tries < 2000; tries++) {
          await pause();
        }
      })(),
    );
    expect(done()).toBe(true);
    fixture.detectChanges();
  }

  async function open({ calm = true, phone = false, battle = battleOf(), resumed = false } = {}) {
    storeSession(ASH_SESSION);
    if (resumed) {
      sessionStorage.setItem(ONGOING_KEY, JSON.stringify({ mode: 'story', gained: 0 }));
    }
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        fakeImages({ cached: true }).provider,
        { provide: CALM_MOTION, useValue: () => calm },
        { provide: NO_MOTION, useValue: () => calm },
        { provide: PHONE_SCREEN, useValue: () => phone },
        { provide: CONFETTI, useValue: { fire: vi.fn(), clear: vi.fn(), textShape: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(BattleComponent);
    const element = fixture.nativeElement as HTMLElement;
    document.body.append(element);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(resumed ? `${BATTLES_URL}/current?mode=story` : BATTLES_URL).flush(battle);
    http.expectOne(ALL_POKEMON_URL).flush(pokemonListResponse('bulbasaur', 'ivysaur'));
    const director = fixture.debugElement.injector.get(BattleDirector);
    const find = <T extends HTMLElement>(selector: string) => element.querySelector<T>(selector);
    const ready = () => until(fixture, () => !director.busy());
    return { fixture, http, element, director, find, ready };
  }

  async function waiting(options: Parameters<typeof open>[0] = {}) {
    const screen = await open(options);
    await until(screen.fixture, () => screen.director.waiting());
    return screen;
  }

  it('shows the trainer alone and waits, with the focus on «Continue»', async () => {
    const { find, element, director } = await waiting();

    expect(find('[data-trainer-name]')!.textContent).toBe('YOUNGSTER');
    expect(document.activeElement).toBe(find('[data-continue]'));
    for (const part of ['foe', 'me', 'foebox', 'mebox']) {
      expect(find(`[data-bt="${part}"]`)!.classList.contains('invisible')).toBe(true);
    }
    expect(director.busy()).toBe(true);
    expect(find('[data-fight]')).toBeNull();
    // Both can still be used while it waits
    expect(find('[data-abandon]')).not.toBeNull();
    expect(find('app-speed-selector')).not.toBeNull();
    expect(snapshotHtml(element.querySelector('.pg-blk')!)).toMatchSnapshot();
  });

  it('goes on to the battle, in order, and nobody is seen in it', async () => {
    for (const [calm, phone] of [
      [true, false],
      [false, false],
      [false, true],
    ]) {
      TestBed.resetTestingModule();
      const { find, element, ready, director } = await waiting({ calm, phone });
      const told: string[] = [];
      const set = director.message.set.bind(director.message);
      director.message.set = (text) => {
        // Letter by letter: only whole sentences count
        if (/[.!?]$/.test(text)) {
          told.push(text);
        }
        set(text);
      };

      find('[data-continue]')!.click();
      await ready();

      expect(told.slice(0, 2)).toEqual(['YOUNGSTER sent out #19.', 'Go, #4!']);
      expect(element.querySelector('app-trainer-intro')).toBeNull();
      expect(find('[data-continue]')).toBeNull();
      expect(find<HTMLButtonElement>('[data-fight]')!.disabled).toBe(false);
      for (const part of ['foe', 'me', 'foebox', 'mebox']) {
        expect(find(`[data-bt="${part}"]`)!.classList.contains('invisible')).toBe(false);
      }
      expect(find('[data-bt="foebox"]')!.style.opacity).toBe('1');
      element.remove();
    }
  });

  it('goes on with the battle after a reload, with nobody introduced again', async () => {
    const { find, ready, director } = await open({ resumed: true });
    await ready();

    expect(find('app-trainer-intro')).toBeNull();
    expect(director.waiting()).toBe(false);
    expect(find<HTMLButtonElement>('[data-fight]')!.disabled).toBe(false);
  });

  it('can be reloaded while the trainer waits', async () => {
    await waiting();

    expect(sessionStorage.getItem(ONGOING_KEY)).not.toBeNull();
  });

  it('can be abandoned while the trainer waits, and nothing goes on behind', async () => {
    const { fixture, http, find, director } = await waiting();
    const left = (fixture.componentInstance.canLeave() as Promise<boolean>).then((it) => it);
    fixture.detectChanges();
    fixture.componentInstance['abandon']();
    http.expectOne(`${BATTLES_URL}/7`).flush({ berries: [] });

    expect(await left).toBe(true);
    const message = director.message();
    await pause();
    await pause();
    expect(director.message()).toBe(message);
    expect(find('[data-fight]:not([disabled])')).toBeNull();
    expect(sessionStorage.getItem(ONGOING_KEY)).toBeNull();
    expect(TestBed.inject(Router).url).toBe('/');
  });

  it('begins as always against a trainer with no sprite', async () => {
    const { ready, director, find } = await open({ battle: battleOf({ trainer: 'RIVAL' }) });
    await ready();

    expect(director.trainer()).toBeNull();
    expect(find('[data-bt="foebox"]')).not.toBeNull();
  });
});
