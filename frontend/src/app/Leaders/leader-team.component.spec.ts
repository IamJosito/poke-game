import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { PokemonCopy } from '../models/capture.model';
import { COPIES_URL } from '../services/capture.service';
import { GYMS_URL } from '../services/gym.service';
import { POKEMON_LIST_URL } from '../services/pokemon.service';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { GymStore } from '../store/gym.store';
import { copyOf } from '../testing/captures';
import { gymsOf, hardGymsOf, routeOf, weeklyOf } from '../testing/gyms';
import { snapshotHtml } from '../testing/html';
import { settle } from '../testing/inventory';
import { pokemonListResponse } from '../testing/pokemon';
import { ASH_SESSION, storeSession } from '../testing/session';
import { LeaderTeamComponent } from './leader-team.component';

const COPIES = [
  copyOf({ id: 1, pokemonId: 1, level: 20, box: null, slot: null, teamSlot: 0 }),
  copyOf({ id: 2, pokemonId: 2, level: 12, box: null, slot: null, teamSlot: 1 }),
  copyOf({ id: 3, pokemonId: 3, level: 11, slot: 0, nickname: 'Venus' }),
  copyOf({ id: 4, pokemonId: 4, level: 10, slot: 1 }),
  copyOf({ id: 5, pokemonId: 5, level: 40, slot: 2, working: true }),
  copyOf({ id: 6, pokemonId: 6, level: 40, slot: 3, reserved: true }),
  copyOf({ id: 7, pokemonId: 7, level: 40, box: 2, slot: 0 }),
];

describe('LeaderTeamComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  async function setup({
    leader = 'brock',
    copies = COPIES as PokemonCopy[],
    last = [] as number[],
    phone = false,
    loggedIn = true,
    hard = false,
    gyms = gymsOf(),
    weekly = false,
  } = {}) {
    storeSession(loggedIn ? ASH_SESSION : null);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PHONE_SCREEN, useValue: () => phone },
        {
          provide: ActivatedRoute,
          useValue: routeOf(hard ? { difficulty: 'hard' } : {}, weekly ? {} : { leader }, {
            weekly,
          }),
        },
      ],
    });
    const store = TestBed.inject(GymStore);
    if (last.length) {
      store.keepTeam(last);
    }
    const router = TestBed.inject(Router);
    const byUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(LeaderTeamComponent);
    const http = TestBed.inject(HttpTestingController);
    const stable = async () => {
      await settle();
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();
    };
    fixture.detectChanges();
    if (loggedIn) {
      http.expectOne(GYMS_URL).flush(gyms);
      await stable();
      http.match(COPIES_URL).forEach((one) => one.flush({ copies, boxSize: 30, boxes: 3 }));
      http
        .match(POKEMON_LIST_URL)
        .forEach((one) =>
          one.flush(
            pokemonListResponse(
              'bulbasaur',
              'ivysaur',
              'venusaur',
              'charmander',
              'charmeleon',
              'charizard',
              'squirtle',
            ),
          ),
        );
    }
    await stable();
    const element = fixture.nativeElement as HTMLElement;
    const find = <T extends HTMLElement>(selector: string) => element.querySelector<T>(selector);
    const press = async (selector: string) => {
      find(selector)!.click();
      await stable();
    };
    const chosen = () =>
      [...element.querySelectorAll('[data-remove]')].map(
        (one) => +one.getAttribute('data-remove')!,
      );
    const note = () => find('[data-note]')!.textContent!.trim();
    const canFight = () => !find<HTMLButtonElement>('[data-fight]')!.disabled;
    return { store, byUrl, navigate, element, find, press, chosen, note, canFight };
  }

  it('starts with the team and adds those of the Boxes', async () => {
    const { store, navigate, element, find, press, chosen, note } = await setup();
    expect(chosen()).toEqual([1, 2]);
    expect(find('[data-count]')!.textContent).toBe('2 / 6');
    expect(find('[data-page]')!.textContent).toBe('Box 1');
    expect(note()).toContain('must reach level 11, that of Brock’s weakest one');
    expect(
      [...element.querySelectorAll('[data-copy]')].map((copy) => copy.getAttribute('aria-label')),
    ).toEqual([
      'Venus, level 11',
      'Charmander, level 10, below the minimum level',
      'Charmeleon, level 40, working on the farm',
      'Charizard, level 40, reserved for a friend',
    ]);
    expect(snapshotHtml(find('app-team-picker')!)).toMatchSnapshot();

    await press('[data-copy="3"]');
    expect(chosen()).toEqual([1, 2, 3]);
    expect(find('[data-copy="3"]')!.getAttribute('aria-pressed')).toBe('true');
    await press('[data-remove="1"]');
    await press('[data-fight]');

    expect(store.team()).toEqual([2, 3]);
    expect(navigate).toHaveBeenCalledWith(['/battle'], {
      queryParams: { mode: 'gym', leader: 'brock' },
    });
  });

  it('says why each one that cannot go stays', async () => {
    const { press, chosen, note } = await setup();
    await press('[data-copy="4"]');
    expect(note()).toBe('Charmander is level 10: it needs level 11.');
    await press('[data-copy="5"]');
    expect(note()).toBe('Charmeleon is working on the farm.');
    await press('[data-copy="6"]');
    expect(note()).toContain('Charizard is waiting');
    expect(chosen()).toEqual([1, 2]);
    // It goes with the next choice
    await press('[data-copy="3"]');
    expect(note()).toContain('must reach level 11');
  });

  it('turns the Boxes around, with the team before the first one', async () => {
    const { element, find, press, chosen } = await setup();
    const shown = () =>
      [...element.querySelectorAll('[data-copy]')].map((copy) => +copy.getAttribute('data-copy')!);
    await press('[data-remove="2"]');
    await press('[data-previous]');
    expect(find('[data-page]')!.textContent).toBe('In your team');
    expect(shown()).toEqual([1, 2]);
    await press('[data-copy="2"]');
    await press('[data-copy="1"]');
    expect(chosen()).toEqual([2]);

    await press('[data-previous]');
    expect(find('[data-page]')!.textContent).toBe('Box 3');
    expect(find('[data-empty]')!.textContent).toContain('This box is empty.');
    await press('[data-previous]');
    expect(shown()).toEqual([7]);
    await press('[data-next]');
    await press('[data-next]');
    await press('[data-next]');
    expect(find('[data-page]')!.textContent).toBe('Box 1');
  });

  it('does not let go nobody, seven, nor two with the same item', async () => {
    const many = Array.from({ length: 7 }, (_, index) =>
      copyOf({ id: index + 1, pokemonId: index + 1, level: 30, slot: index }),
    );
    const same = many.map((copy) => (copy.id < 3 ? { ...copy, heldItem: 'leftovers' } : copy));
    const { press, chosen, note, canFight } = await setup({ copies: same });
    expect(chosen()).toEqual([]);
    expect(note()).toBe('Choose at least one Pokémon.');
    expect(canFight()).toBe(false);

    for (const id of [1, 3, 4, 5, 6, 2]) {
      await press(`[data-copy="${id}"]`);
    }
    await vi.waitFor(() =>
      expect(note()).toBe(
        'Bulbasaur and Ivysaur hold the same item: Leftovers. Take one out or change its item in the Box.',
      ),
    );
    expect(canFight()).toBe(false);
    await press('[data-copy="7"]');
    expect(note()).toBe('You already have 6 Pokémon. Take one out to add another.');

    await press('[data-remove="2"]');
    expect(canFight()).toBe(true);
  });

  it('starts with the last team, without those that cannot go any more', async () => {
    const { chosen } = await setup({ last: [7, 4, 1] });
    expect(chosen()).toEqual([7, 1]);
  });

  it('has only the numbers and the button at hand on phones', async () => {
    const { find } = await setup({ phone: true });
    expect(find('app-leader-facts')).toBeNull();
    expect(find('[data-against]')!.textContent).toContain('Against Brock · minimum level 11');
  });

  it.each(['misty', 'nobody'])(
    'leads back to the list from %s, who cannot be fought',
    async (id) => {
      const { byUrl, find } = await setup({ leader: id });
      expect(byUrl).toHaveBeenCalledWith('/leaders', { replaceUrl: true });
      expect(find('app-team-picker')).toBeNull();
    },
  );

  it('asks a visitor to log in', async () => {
    const { find } = await setup({ loggedIn: false });
    expect(find('[data-guest]')).not.toBeNull();
  });

  describe('for the weekly challenge', () => {
    const weekly = { weekly: true, gyms: { ...gymsOf(), weekly: weeklyOf() } };

    it('asks for no level and starts the challenge', async () => {
      const { store, navigate, element, find, press, chosen, note } = await setup(weekly);

      expect(chosen()).toEqual([1, 2]);
      expect(find('app-leader-facts')!.textContent).toContain('Misty');
      expect(find('app-leader-facts')!.textContent).not.toContain('Minimum level');
      expect(note()).toBe('Any level will do. You can take fewer than 6.');
      expect(element.querySelector('[data-copy="4"].pg-dark')).toBeNull();
      expect(snapshotHtml(find('app-leader-facts')!)).toMatchSnapshot();

      await press('[data-fight]');
      expect(store.team()).toEqual([1, 2]);
      expect(navigate).toHaveBeenCalledWith(['/battle'], { queryParams: { mode: 'weekly' } });
    });

    it('says who it is against on phones', async () => {
      const { find } = await setup({ ...weekly, phone: true });
      expect(find('[data-against]')!.textContent!.trim()).toBe('Against Misty · weekly challenge');
    });

    it.each([
      ['won', { ...gymsOf(), weekly: weeklyOf({ won: true }) }],
      ['not bought', gymsOf()],
    ])('leads back to the list when it is %s', async (_, gyms) => {
      const { byUrl, find } = await setup({ weekly: true, gyms });
      expect(byUrl).toHaveBeenCalledWith('/leaders', { replaceUrl: true });
      expect(find('app-team-picker')).toBeNull();
    });
  });

  describe('in hard', () => {
    const LEVELS = [
      copyOf({ id: 1, pokemonId: 1, level: 62, box: null, slot: null, teamSlot: 0 }),
      copyOf({ id: 2, pokemonId: 2, level: 34, box: null, slot: null, teamSlot: 1 }),
      copyOf({ id: 3, pokemonId: 3, level: 50, slot: 0 }),
      copyOf({ id: 4, pokemonId: 4, level: 51, slot: 1 }),
    ];
    const hard = { hard: true, gyms: hardGymsOf(), copies: LEVELS };

    it('shows those above level 50 going down to it, and nobody is left out', async () => {
      const { store, navigate, element, find, press, chosen, note } = await setup(hard);
      const levels = (selector: string) =>
        [...element.querySelectorAll(`${selector} small`)].map((level) =>
          level.textContent!.replace(/\s+/g, ' ').trim(),
        );

      expect(chosen()).toEqual([1, 2]);
      expect(levels('[data-remove]')).toEqual(['62 → 50', 'Lv. 34']);
      expect(levels('[data-copy]')).toEqual(['Lv. 50', '51 → 50']);
      expect(element.querySelector('[data-copy].pg-dark')).toBeNull();
      expect(note()).toContain('Those above level 50 battle at level 50.');
      expect(find('app-leader-facts')!.textContent).toContain('Level 50 at most');
      expect(find('[data-testid="back"]')!.getAttribute('href')).toBe('/leaders?difficulty=hard');
      expect(snapshotHtml(find('[data-chosen]')!)).toMatchSnapshot();

      await press('[data-fight]');
      expect(store.team('hard')).toEqual([1, 2]);
      expect(store.team()).toEqual([]);
      expect(navigate).toHaveBeenCalledWith(['/battle'], {
        queryParams: { mode: 'gym', leader: 'brock', difficulty: 'hard' },
      });
    });

    it('says it in fewer words on phones', async () => {
      const { find, note } = await setup({ ...hard, phone: true });
      expect(find('[data-against]')!.textContent!.trim()).toBe('Against Brock · level 50 at most');
      expect(note()).toContain('go down to 50; the rest battle at their own');
    });

    it.each([
      ['without the 8 medals', gymsOf('brock'), 'brock'],
      ['with the medal locked', hardGymsOf(), 'misty'],
    ])('leads back to its list %s', async (_, gyms, leader) => {
      const { byUrl, find } = await setup({ ...hard, gyms, leader });
      expect(find('app-team-picker')).toBeNull();
      expect(byUrl).toHaveBeenCalledWith('/leaders?difficulty=hard', { replaceUrl: true });
    });
  });
});
