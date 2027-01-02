import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { BattleZones } from '../models/battle-zone.model';
import { ZONES_URL } from '../services/battle-zone.service';
import { LanguageService } from '../services/language.service';
import { POKEMON_LIST_URL } from '../services/pokemon.service';
import { AuthStore } from '../store/auth.store';
import { battleZones } from '../testing/battle-zones';
import { snapshotHtml } from '../testing/html';
import { settle } from '../testing/inventory';
import { pokemonListResponse } from '../testing/pokemon';
import { ASH_SESSION, storeSession } from '../testing/session';
import { BattleZonesComponent, ZoneMode } from './battle-zones.component';

const SEEN_URL = `${ZONES_URL}/seen`;

describe('BattleZonesComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup(
    mode: ZoneMode,
    list: BattleZones | null = battleZones(22),
    { loggedIn = true } = {},
  ) {
    storeSession(loggedIn ? ASH_SESSION : null);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { data: { mode } } } },
      ],
    });
    const fixture = TestBed.createComponent(BattleZonesComponent);
    document.body.append(fixture.nativeElement);
    const http = TestBed.inject(HttpTestingController);
    const stable = async () => {
      await settle();
      await fixture.whenStable();
    };
    fixture.detectChanges();
    if (list) {
      http.expectOne(ZONES_URL).flush(list);
      await stable();
    }
    const element = fixture.nativeElement as HTMLElement;
    const find = (selector: string) => element.querySelector<HTMLElement>(selector);
    const text = (selector: string) => find(selector)!.textContent!.replace(/\s+/g, ' ').trim();
    const click = async (selector: string) => {
      find(selector)!.click();
      await stable();
    };
    const pressed = () => find('[data-zone][aria-pressed="true"]')?.dataset['zone'];
    return { fixture, http, element, find, text, click, pressed, stable };
  }

  it('shows the zones of the tall grass, with the last one open chosen', async () => {
    const { element, find, http, pressed, text } = await setup('wild');

    expect(pressed()).toBe('costa');
    expect(element.querySelectorAll('[data-zone] .zone-locked')).toHaveLength(5);
    expect(find('[data-zone="cueva"]')!.getAttribute('aria-label')).toBe(
      'Zone 4, Cave, levels 27 to 35, locked until reputation 33',
    );
    expect(text('[data-legendaries]')).toBe('LegendariesFrom zone 5');
    expect(find('[data-go]')!.getAttribute('href')).toBe('/battle?mode=wild&zone=costa');
    http.expectOne({ url: SEEN_URL, method: 'POST' });
    expect(find('[data-testid="back"]')!.getAttribute('href')).toBe('/battles');
    expect(snapshotHtml(find('[data-zone-card]')!.parentElement!)).toMatchSnapshot();
  });

  it('shows who is fought in each zone and the streak against them', async () => {
    const { click, find, text } = await setup('trainers');

    expect(text('[data-trainers]')).toBe('Youngster, Bug Catcher, Black Belt and Expert');
    expect(text('[data-streak]')).toBe('Streak against trainers×2+10% ₽REP ×1.5i');
    expect(find('[data-go]')!.getAttribute('href')).toBe('/battle?mode=story&zone=costa');
    expect(snapshotHtml(find('[data-zone-card]')!)).toMatchSnapshot();

    await click('[data-zone="pradera"]');
    expect(text('[data-trainers]')).toBe('Youngster, Bug Catcher and Hiker');
    expect(find('[data-go]')!.getAttribute('href')).toBe('/battle?mode=story&zone=pradera');
  });

  it('opens the table of the reputation multipliers, with the tier of now marked', async () => {
    const { click, element, find, stable } = await setup('trainers', {
      ...battleZones(22),
      streak: 7,
      reputationMultiplier: 25,
    });
    expect(find('app-tiers-dialog')).toBeNull();

    await click('[data-tiers-button]');
    const rows = [...element.querySelectorAll('[data-tiers] li')].map((row) =>
      row.textContent!.replace(/\s+/g, ' ').trim(),
    );
    expect(rows).toEqual([
      'Streak of 0 to 2×1.5',
      'Streak of 3 to 5×2',
      'Streak of 6 to 9Now×2.5',
      'Streak of 10 to 19×3',
      'Streak of 20 or more×4',
    ]);
    expect(find('[data-tiers] [aria-current]')!.textContent).toContain('×2.5');
    expect(snapshotHtml(find('[data-tiers]')!)).toMatchSnapshot();

    await click('[data-tiers] [data-close-x]');
    await stable();
    expect(find('app-tiers-dialog')).toBeNull();
  });

  it('writes the names of the trainers in Spanish', async () => {
    const { fixture, stable, text } = await setup('trainers');
    TestBed.inject(LanguageService).use('es');
    await TestBed.inject(LanguageService).ready();
    fixture.changeDetectorRef.markForCheck();
    await stable();

    expect(text('[data-trainers]')).toBe('Joven, Cazabichos, Karateka y Anciano/a');
  });

  it('tells the reputation a locked zone asks for, with no way in', async () => {
    const { click, find, pressed, text } = await setup('wild');
    await click('[data-zone="cueva"]');

    expect(pressed()).toBe('cueva');
    expect(text('[data-reputation]')).toBe('22 / 33');
    expect(find('[data-go]')).toBeNull();
    expect(find('[data-locked]')!.hasAttribute('disabled')).toBe(true);
    expect(snapshotHtml(find('[data-zone-card]')!)).toMatchSnapshot();
  });

  it('says that the legendaries come out where they do', async () => {
    const { text } = await setup('wild', battleZones(45));
    expect(text('[data-legendaries]')).toBe('LegendariesMay appear');
  });

  it('tells a new zone, which is the one chosen, until the notice is closed', async () => {
    const { click, element, find, pressed, text } = await setup('wild', battleZones(33, ['cueva']));

    expect(pressed()).toBe('cueva');
    expect(element.querySelectorAll('[data-new]')).toHaveLength(1);
    expect(text('[data-zone="cueva"] [data-new]')).toBe('New!');
    expect(snapshotHtml(find('[data-opened]')!)).toMatchSnapshot();

    await click('[data-close-notice]');
    expect(find('[data-opened]')).toBeNull();
    expect(document.activeElement).toBe(find('[data-zone="cueva"]'));
    // The tag stays until the next visit
    expect(find('[data-new]')).not.toBeNull();
  });

  it('tells several new zones one after another', async () => {
    const { click, find } = await setup('trainers', battleZones(60, ['ruinas', 'nieve']));

    expect(find('[data-opened]')!.dataset['opened']).toBe('ruinas');
    await click('[data-close-notice]');
    expect(find('[data-opened]')!.dataset['opened']).toBe('nieve');
    await click('[data-close-notice]');
    expect(find('[data-opened]')).toBeNull();
  });

  it('asks a visitor to log in, and for nothing to the server', async () => {
    const { click, find, http } = await setup('wild', null, { loggedIn: false });
    const login = vi.spyOn(TestBed.inject(AuthStore), 'openLogin').mockReturnValue(undefined);

    expect(find('[data-guest]')!.textContent).toContain('Log in to choose a zone');
    http.expectNone(ZONES_URL);
    await click('[data-guest] button');
    expect(login).toHaveBeenCalled();
  });

  it('can ask again when the zones do not come', async () => {
    const { click, find, http, stable } = await setup('wild', null);
    http.expectOne(ZONES_URL).flush(null, { status: 500, statusText: 'Error' });
    await stable();
    expect(find('[data-failed]')).not.toBeNull();
    http.expectNone(SEEN_URL);

    await click('[data-retry]');
    http.expectOne(ZONES_URL).flush(battleZones(1));
    await stable();
    expect(find('[data-zone="pradera"]')).not.toBeNull();
    // The zones stay when telling that they are seen fails
    http.expectOne(SEEN_URL).flush(null, { status: 500, statusText: 'Error' });
    await stable();
    expect(find('[data-zone="pradera"]')).not.toBeNull();
  });

  it('does not count as seen what a page left too soon did not show', async () => {
    const { fixture, http, stable } = await setup('wild', null);
    const request = http.expectOne(ZONES_URL);
    fixture.destroy();
    await stable();

    expect(request.cancelled).toBe(true);
    http.expectNone(SEEN_URL);
  });

  describe('with the upgrades of the shiny shop', () => {
    const bought = (changes: Partial<BattleZones> = {}): BattleZones => ({
      ...battleZones(22),
      lures: {},
      whistlesLeft: 1,
      ...changes,
    });
    const card = (find: (selector: string) => HTMLElement | null) => find('[data-zone-card]')!;

    /** Opens the whistle, with the names of the species it shows */
    async function blow(species: number[] | null) {
      const page = await setup('wild', bought());
      // The names are asked for as the dialog opens, and until they come nothing is stable
      page.find('[data-whistle-use]')!.click();
      TestBed.tick();
      page.http
        .expectOne(POKEMON_LIST_URL)
        .flush(pokemonListResponse('bulbasaur', 'ivysaur', 'venusaur', 'charmander'));
      const request = page.http.expectOne(`${ZONES_URL}/costa/whistle`);
      if (species) {
        request.flush({ species });
      } else {
        request.flush(null, { status: 500, statusText: 'Server Error' });
      }
      await page.stable();
      return page;
    }

    it('shows nothing new without them', async () => {
      const { find } = await setup('wild');

      expect(find('[data-lure]')).toBeNull();
      expect(find('[data-whistle]')).toBeNull();
    });

    it('shows nothing of them to those who fight trainers', async () => {
      const { find } = await setup('trainers', bought());

      expect(find('[data-lure]')).toBeNull();
      expect(find('[data-whistle]')).toBeNull();
    });

    it('offers the lure and the whistle in the card of the zone', async () => {
      const { find, text } = await setup('wild', bought());

      expect(text('[data-lure]')).toMatch(
        /Lure ?One more type appears twice as often ?Choose type/,
      );
      expect(text('[data-whistle]')).toMatch(/Old whistle ?Choose a species, once a day ?Use/);
      expect(find('[data-lure-type]')).toBeNull();
      expect(snapshotHtml(card(find))).toMatchSnapshot();
    });

    it('shows the lure that is set and the whistle already used', async () => {
      const { find, text } = await setup(
        'wild',
        bought({ lures: { costa: 'dragon' }, whistlesLeft: 0 }),
      );

      expect(text('[data-lure]')).toMatch(/Lure ?Dragon appears twice as often here ?Change/);
      expect(text('[data-whistle]')).toMatch(/Old whistle ?Come back tomorrow ?Used/);
      expect((find('[data-whistle-use]') as HTMLButtonElement).disabled).toBe(true);
      expect(find('[data-lure-type]')!.textContent).toContain('Dragon');
      expect(snapshotHtml(card(find))).toMatchSnapshot();
    });

    it('puts a lure of another type in the zone', async () => {
      const { find, click, http, stable, text } = await setup('wild', bought());

      await click('[data-lure-choose]');
      const dialog = () => find('[data-lure-dialog]');
      expect((find('[data-put]') as HTMLButtonElement).disabled).toBe(true);
      // The zone already favours them
      expect((find('[data-type="water"]') as HTMLButtonElement).disabled).toBe(true);
      await click('[data-type="dragon"]');
      expect(snapshotHtml(dialog()!)).toMatchSnapshot();

      await click('[data-put]');
      const request = http.expectOne({ url: `${ZONES_URL}/costa/lure`, method: 'PUT' });
      expect(request.request.body).toEqual({ type: 'dragon' });
      request.flush(null);
      await stable();

      expect(dialog()).toBeNull();
      expect(text('[data-lure]')).toContain('Dragon appears twice as often here');
    });

    it('says that the lure could not be set, and can be closed', async () => {
      const { find, click, http, stable } = await setup('wild', bought());

      await click('[data-lure-choose]');
      await click('[data-type="fire"]');
      await click('[data-put]');
      http
        .expectOne(`${ZONES_URL}/costa/lure`)
        .flush(null, { status: 500, statusText: 'Server Error' });
      await stable();

      expect(find('[data-lure-dialog] [role="alert"]')).not.toBeNull();
      await click('[data-lure-dialog] [data-cancel]');
      expect(find('[data-lure-dialog]')).toBeNull();
    });

    it('calls a species of the Pokédex with the whistle, and goes to the battle', async () => {
      const { find, click, fixture } = await blow([1, 4]);
      const go = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

      expect(find('[data-species="2"]')).toBeNull();
      expect(find('[data-go][disabled]') as HTMLButtonElement | null).not.toBeNull();

      await click('[data-species="4"]');
      expect(snapshotHtml(find('[data-whistle-dialog]')!)).toMatchSnapshot();

      const search = find('[data-search]') as HTMLInputElement;
      search.value = 'bulba';
      search.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(find('[data-species="4"]')).toBeNull();
      search.value = '4';
      search.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      await click('[data-whistle-dialog] [data-go]');
      expect(go).toHaveBeenCalledWith(['/battle'], {
        queryParams: { mode: 'wild', zone: 'costa', species: 4 },
      });
      expect(find('[data-whistle-dialog]')).toBeNull();
    });

    it('asks again for the species when they do not come', async () => {
      const { find, click, http, stable } = await blow(null);

      await click('[data-retry]');
      http.expectOne(`${ZONES_URL}/costa/whistle`).flush({ species: [] });
      await stable();

      expect(find('[data-no-match]')!.textContent).toContain('No species matches');
    });
  });
});
