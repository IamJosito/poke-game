import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PokemonCopy } from '../models/capture.model';
import { BattleRare } from '../models/battle.model';
import { BattleZones } from '../models/battle-zone.model';
import { BATTLES_URL } from '../services/battle.service';
import { ZONES_URL } from '../services/battle-zone.service';
import { CAPTURES_URL, COPIES_URL } from '../services/capture.service';
import { INVENTORY_URL } from '../services/inventory.service';
import { MEDALS_WON } from '../services/medals';
import { accessNavigation } from '../testing/access';
import { battleZones } from '../testing/battle-zones';
import { capturesOf, copyOf } from '../testing/captures';
import { snapshotHtml } from '../testing/html';
import { inventoryOf, settle } from '../testing/inventory';
import { ASH_SESSION, storeSession } from '../testing/session';
import { BattlesComponent } from './battles.component';

describe('BattlesComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  async function setup({
    loggedIn = true,
    zones = battleZones(22, ['costa']) as BattleZones | null,
    medals = 0,
    choice = undefined as BattleRare['choice'],
    copies = [copyOf()] as PokemonCopy[] | 'failed' | 'pending',
  } = {}) {
    storeSession(loggedIn ? ASH_SESSION : null);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MEDALS_WON, useValue: signal(medals) },
      ],
    });
    const fixture = TestBed.createComponent(BattlesComponent);
    const http = TestBed.inject(HttpTestingController);
    const stable = async () => {
      await settle();
      await fixture.whenStable();
    };
    fixture.detectChanges();
    if (loggedIn) {
      await settle();
      const answer = http.expectOne(ZONES_URL);
      if (zones) {
        answer.flush(zones);
      } else {
        answer.flush('boom', { status: 500, statusText: 'Error' });
      }
      http.expectOne(`${BATTLES_URL}/rare`).flush({ progress: { wins: 0, of: 10 }, choice });
      await settle();
      const answers: Record<string, object> = {
        [CAPTURES_URL]: capturesOf([]),
        [INVENTORY_URL]: inventoryOf({
          activeBerry: { id: 'occa-berry', endsAt: '2026-12-07T10:03:00Z', secondsLeft: 95 },
        }),
      };
      if (copies === 'failed') {
        http.expectOne(COPIES_URL).flush('boom', { status: 500, statusText: 'Error' });
      } else if (copies !== 'pending') {
        http.expectOne(COPIES_URL).flush({ copies, boxSize: 30, boxes: 40 });
      }
      for (const [url, body] of Object.entries(answers)) {
        http.match(url).forEach((request) => request.flush(body));
      }
    }
    if (copies === 'pending') {
      await settle();
      fixture.detectChanges();
    } else {
      await stable();
    }
    const element = fixture.nativeElement as HTMLElement;
    const find = <T extends HTMLElement>(selector: string) => element.querySelector<T>(selector);
    const text = (selector: string) => find(selector)?.textContent?.replace(/\s+/g, ' ').trim();
    const link = (option: string) =>
      find(`[data-option="${option}"] [data-go]`)?.getAttribute('href');
    return { element, find, fixture, http, link, text };
  }

  it('offers the three ways to battle, with the tournament locked', async () => {
    const { element, find, http, link, text } = await setup();

    expect(link('wild')).toBe('/battles/wild');
    expect(link('trainers')).toBe('/battles/trainers');
    expect(text('[data-option="wild"] [data-tag]')).toBe('3 of 8 zones');
    expect(text('[data-option="trainers"] [data-tag]')).toBe('Streak ×2');
    expect(text('[data-option="tournament"] [data-tag]')).toBe('0 / 8 badges');
    expect(find<HTMLButtonElement>('[data-option="tournament"] button')!.disabled).toBe(true);
    // Looking at this page does not count as seeing the new zones
    http.expectNone(`${ZONES_URL}/seen`);
    expect(snapshotHtml(element.querySelector('[data-option]')!.parentElement!)).toMatchSnapshot();
  });

  it('tells what is carried, with the berry that is working', async () => {
    const { text, find } = await setup();
    expect(text('[data-ball="poke-ball"]')).toBe('Poké Ball×50');
    expect(text('[data-active-berry] [data-berry-time]')).toBe('1:35');
    expect(find('[data-open-bag]')!.getAttribute('href')).toBe('/bag');
    expect(find('[data-rare-pending]')).toBeNull();
  });

  it('opens the tournament with the eight medals', async () => {
    const { link, text } = await setup({ medals: 8 });
    expect(text('[data-option="tournament"] [data-tag]')).toBe('Open!');
    expect(text('[data-option="tournament"] [data-go]')).toBe('See the tournament');
    expect(link('tournament')).toBe('/battles/tournament');
  });

  it('leaves out the zones and the streak when they are not known or there is none', async () => {
    const failed = await setup({ zones: null });
    expect(failed.find('[data-option="wild"] [data-tag]')).toBeNull();
    expect(failed.link('wild')).toBe('/battles/wild');
    TestBed.resetTestingModule();

    const none = await setup({ zones: { ...battleZones(22), streak: 0 } });
    expect(none.find('[data-option="trainers"] [data-tag]')).toBeNull();
  });

  it('offers the rare item pending to choose, until it is', async () => {
    const { find, fixture, http } = await setup({ choice: { options: [], money: 10000 } });
    find('[data-rare-pending]')!.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(find('[data-rare-money]')!.textContent).toContain('+₽10,000');
    });

    find('[data-choose]')!.click();
    http.expectOne(`${BATTLES_URL}/rare/choice`).flush({
      itemId: null,
      money: 10000,
      rare: { progress: { wins: 2, of: 10 } },
      wallet: { pokedollars: 10000, shinyTokens: 0 },
    });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(find('app-battle-rares')).toBeNull();
    });
    expect(find('[data-rare-pending]')).toBeNull();
  });

  it('takes an account with no Pokémon to catch its first one with the minigames', async () => {
    const { find, link, text } = await setup({ copies: [] });

    expect(link('wild')).toBe('/minigames');
    expect(text('[data-option="wild"] [data-go]')).toBe('Catch');
    expect(text('[data-option="wild"] .pg-mut')).toContain('Catch your first Pokémon here');
    expect(find('[data-option="wild"] [data-tag]')).toBeNull();
  });

  it.each(['pending', 'failed'] as const)(
    'leads to the zones while the Pokémon of the account are %s',
    async (copies) => {
      const { link } = await setup({ copies });
      expect(link('wild')).toBe('/battles/wild');
    },
  );

  it('only lets a visitor catch, and offers an account', async () => {
    const { element, find, http, link } = await setup({ loggedIn: false });

    expect(link('wild')).toBe('/minigames');
    expect(link('trainers')).toBeUndefined();
    expect(link('tournament')).toBeUndefined();
    expect(element.querySelectorAll('[data-lock]')).toHaveLength(2);
    expect(find('[data-tag]')).toBeNull();
    expect(find('[data-carry]')).toBeNull();
    http.expectNone(ZONES_URL);
    expect(snapshotHtml(find('[data-guest]')!)).toMatchSnapshot();

    const navigate = accessNavigation();
    find('[data-register]')!.click();
    expect(navigate).toHaveBeenLastCalledWith('/register');
    find('[data-login]')!.click();
    expect(navigate).toHaveBeenLastCalledWith('/login');
  });
});
