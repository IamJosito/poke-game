import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Tournament } from '../models/tournament.model';
import { TOURNAMENT_URL } from '../services/tournament.service';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { CALM_MOTION } from '../shared/reduced-motion';
import { PageClock } from '../shared/Standby/page-clock';
import { ToastService } from '../shared/Toast/toast.service';
import { TournamentStore } from '../store/tournament.store';
import { snapshotHtml } from '../testing/html';
import { settle } from '../testing/inventory';
import { ASH_SESSION, storeSession } from '../testing/session';
import { tournamentEndOf, tournamentOf, tournamentRunOf } from '../testing/tournament';
import { BracketComponent } from './bracket.component';
import { TournamentTeamComponent } from './tournament-team.component';
import { TournamentComponent } from './tournament.component';

describe('The pages of the tournament', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  async function setup(
    page: Type<unknown>,
    {
      tournament = tournamentOf(tournamentRunOf(2)) as Tournament | null,
      phone = false,
      calm = false,
      loggedIn = true,
      before = (_store: InstanceType<typeof TournamentStore>) => {},
    } = {},
  ) {
    storeSession(loggedIn ? ASH_SESSION : null);
    /** The waits of what is shown happening, one at a time */
    const waits: (() => void)[] = [];
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PHONE_SCREEN, useValue: () => phone },
        { provide: CALM_MOTION, useValue: () => calm },
      ],
    });
    vi.spyOn(TestBed.inject(PageClock), 'after').mockImplementation((_, run) => {
      waits.push(run);
      return () => waits.splice(waits.indexOf(run), 1);
    });
    const byUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const store = TestBed.inject(TournamentStore);
    const http = TestBed.inject(HttpTestingController);
    if (loggedIn && tournament) {
      const loading = store.load();
      http.expectOne(TOURNAMENT_URL).flush(tournament);
      await loading;
      before(store);
    }
    const fixture = TestBed.createComponent(page);
    const stable = async () => {
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();
    };
    await stable();
    const element = fixture.nativeElement as HTMLElement;
    const find = <T extends HTMLElement>(selector: string) => element.querySelector<T>(selector);
    const text = (selector: string) => find(selector)?.textContent?.replace(/\s+/g, ' ').trim();
    const press = async (selector: string) => {
      find(selector)!.click();
      await stable();
    };
    const tick = async () => {
      waits.shift()!();
      await stable();
    };
    return { fixture, element, http, store, byUrl, find, text, press, tick, waits, stable };
  }

  describe('the way in', () => {
    it('tells the rules and the prizes, and starts one', async () => {
      const { http, find, text, press, byUrl, element } = await setup(TournamentComponent, {
        tournament: tournamentOf(),
      });
      expect(text('[data-final-prize]')).toBe('Champion ₽370 and a rare item');
      expect(find('[data-halfway]')).toBeNull();
      expect(snapshotHtml(element.querySelector('.pg-card')!)).toMatchSnapshot();
      expect(
        [...element.querySelectorAll('[data-prizes] .pg-well b')].map((one) => one.textContent),
      ).toEqual(['₽100', '₽140', '₽190', '₽370 and a rare item']);

      await press('[data-start]');
      http.expectOne({ method: 'POST', url: TOURNAMENT_URL }).flush(tournamentRunOf());
      await vi.waitFor(() => expect(byUrl).toHaveBeenCalledWith('/battles/tournament/team'));
    });

    it('promises money to who has every rare item', async () => {
      const tournament = tournamentOf();
      tournament.rewards.win.item.money = 200;
      const { text } = await setup(TournamentComponent, { tournament });
      expect(text('[data-final-prize]')).toBe('Champion ₽370 and ₽200 extra');
    });

    it('tells that it could not start, or asks how it is when it is refused', async () => {
      const { http, press, byUrl, stable } = await setup(TournamentComponent, {
        tournament: tournamentOf(),
      });
      http.match(TOURNAMENT_URL).forEach((request) => request.flush(tournamentOf()));
      const error = vi.spyOn(TestBed.inject(ToastService), 'error');
      await press('[data-start]');
      http.expectOne({ method: 'POST', url: TOURNAMENT_URL }).error(new ProgressEvent('error'));
      await stable();
      expect(error).toHaveBeenCalledWith('Could not connect. Try again.');

      await press('[data-start]');
      http
        .expectOne({ method: 'POST', url: TOURNAMENT_URL })
        .flush({ code: 'TOURNAMENT_RUNNING' }, { status: 409, statusText: 'No' });
      await stable();
      http.expectOne({ method: 'GET', url: TOURNAMENT_URL });
      expect(byUrl).not.toHaveBeenCalled();
    });

    it('goes on with the one halfway', async () => {
      const { find, text } = await setup(TournamentComponent);
      expect(text('[data-halfway]')).toBe('Tournament halfway You are in the semifinal. 2 won');
      expect(find('[data-continue]')!.getAttribute('href')).toBe('/battles/tournament/bracket');
      expect(find('[data-start]')).toBeNull();
    });

    it.each([
      [0, false, 'You have not won any money in it yet.'],
      [2, true, 'The ₽240 you have already won are yours.'],
    ])('asks before leaving it (%s won, battle: %s)', async (played, battle, kept) => {
      const { http, find, text, press, stable, store } = await setup(TournamentComponent, {
        tournament: tournamentOf(tournamentRunOf(played, { battle })),
      });
      const success = vi.spyOn(TestBed.inject(ToastService), 'success');
      await press('[data-leave-tournament]');
      expect(text('app-confirm-dialog')).toContain(kept);
      expect(text('app-confirm-dialog')!.includes('the battle you have halfway')).toBe(battle);

      (find('app-confirm-dialog .pg-dan') as HTMLElement).click();
      http
        .expectOne({ method: 'DELETE', url: TOURNAMENT_URL })
        .flush(tournamentEndOf(played + 1, false));
      await stable();
      expect(store.run()).toBeNull();
      expect(find('app-confirm-dialog')).toBeNull();
      expect(find('[data-start]')).not.toBeNull();
      expect(success).toHaveBeenCalledWith(
        played
          ? 'Out in the semifinal. You keep the ₽240 you had won.'
          : 'Out in the round of 16. You had not won any round.',
      );
    });

    it('leads to the battles without the eight medals', async () => {
      const { byUrl } = await setup(TournamentComponent, {
        tournament: tournamentOf(null, { open: false, medals: 7 }),
      });
      expect(byUrl).toHaveBeenCalledWith('/battles', { replaceUrl: true });
    });

    it('asks visitors to log in, and offers to load it again', async () => {
      const guest = await setup(TournamentComponent, { loggedIn: false });
      expect(guest.find('[data-guest]')).not.toBeNull();
      guest.http.expectNone(TOURNAMENT_URL);
      TestBed.resetTestingModule();

      const { http, press, find, stable } = await setup(TournamentComponent, { tournament: null });
      http.expectOne(TOURNAMENT_URL).flush('boom', { status: 500, statusText: 'Error' });
      await stable();
      await press('[data-retry]');
      http.expectOne(TOURNAMENT_URL).flush(tournamentOf());
      await stable();
      expect(find('[data-start]')).not.toBeNull();
    });
  });

  describe('the team', () => {
    it.each([false, true])('shows the six lent (phone: %s)', async (phone) => {
      const { element, find } = await setup(TournamentTeamComponent, { phone });
      expect(element.querySelectorAll('[data-team] li')).toHaveLength(6);
      expect(find('[data-bracket]')!.getAttribute('href')).toBe('/battles/tournament/bracket');
      expect(snapshotHtml(find('[data-team] li')!)).toMatchSnapshot();
    });

    it('leads to the way in without a tournament', async () => {
      const { byUrl } = await setup(TournamentTeamComponent, { tournament: tournamentOf() });
      expect(byUrl).toHaveBeenCalledWith('/battles/tournament', { replaceUrl: true });
    });
  });

  describe('the bracket', () => {
    /** Who is known to be in a round of a wide screen, by their index */
    const inRound = (element: HTMLElement, round: number) =>
      [...element.querySelectorAll(`[data-round="${round}"] [data-entrant]`)]
        .map((slot) => slot.getAttribute('data-entrant'))
        .filter((index) => index !== 'none')
        .map(Number);

    it('shows it as it stands after a reload, with the way of the player', async () => {
      const { element, text, find, waits } = await setup(BracketComponent);
      expect(waits).toHaveLength(0);
      expect(text('[data-subtitle]')).toBe('Semifinal');
      expect(text('[data-rival]')).toBe('Your rival:Policeman Marcos');
      expect(find('[data-battle]')!.getAttribute('href')).toBe('/battle?mode=tournament');
      expect(inRound(element, 1)).toHaveLength(16);
      expect(inRound(element, 2)).toEqual([0, 3, 4, 7, 8, 10, 13, 15]);
      expect(inRound(element, 3)).toEqual([0, 4, 10, 13]);
      expect(inRound(element, 4)).toEqual([]);
      expect(element.querySelectorAll('[data-round="1"] .out')).toHaveLength(8);
      // Three lines for each of the two battles won
      expect(element.querySelectorAll('[data-won]')).toHaveLength(6);
      expect(snapshotHtml(find('app-bracket-tree')!)).toMatchSnapshot();
    });

    it('names a woman as the sprite she has', async () => {
      const { element } = await setup(BracketComponent);
      const rosa = element.querySelector('[data-entrant="2"]')!;
      expect(rosa.textContent).toContain('Expert Rosa');
      expect(rosa.querySelector('img')!.src).toContain('expertf-gen6');
      const tomas = element.querySelector('[data-entrant="13"] img') as HTMLImageElement;
      expect(tomas.src).toContain('expert-gen6');
    });

    it('brings the entrants out one by one after the draw, once', async () => {
      const { element, tick, find, store, waits, http, stable } = await setup(BracketComponent, {
        tournament: tournamentOf(),
      });
      const starting = store.start();
      http.expectOne({ method: 'POST', url: TOURNAMENT_URL }).flush(tournamentRunOf());
      await starting;
      await stable();
      expect(inRound(element, 1)).toEqual([]);
      expect(find('[data-battle]')).toBeNull();
      await tick();
      await tick();
      expect(inRound(element, 1)).toEqual([0, 1]);
      for (let left = 14; left > 0; left--) {
        await tick();
      }
      expect(inRound(element, 1)).toHaveLength(16);
      await tick();
      expect(store.news()).toBeNull();
      expect(waits).toHaveLength(0);
      expect(find('[data-battle]')).not.toBeNull();
    });

    it('settles the battles of the round won one by one', async () => {
      const { element, tick, text, press, store } = await setup(BracketComponent, {
        tournament: tournamentOf(tournamentRunOf(1)),
        before: (store) => store.ended(tournamentEndOf(2)),
      });
      expect(text('[data-subtitle]')).toBe('Quarterfinals');
      expect(inRound(element, 3)).toEqual([]);
      expect(element.querySelectorAll('[data-won]')).toHaveLength(3);
      await tick();
      expect(inRound(element, 3)).toEqual([0]);
      expect(element.querySelectorAll('[data-round="2"] .out')).toHaveLength(1);
      expect(element.querySelectorAll('[data-won]')).toHaveLength(6);

      await press('[data-skip]');
      expect(store.news()).toBeNull();
      expect(text('[data-subtitle]')).toBe('Semifinal');
      expect(inRound(element, 3)).toEqual([0, 4, 10, 13]);
    });

    it('goes straight to how it stands with less motion, and once left halfway', async () => {
      const news = (store: InstanceType<typeof TournamentStore>) => store.ended(tournamentEndOf(2));
      const calm = await setup(BracketComponent, {
        tournament: tournamentOf(tournamentRunOf(1)),
        calm: true,
        before: news,
      });
      expect(calm.store.news()).toBeNull();
      TestBed.resetTestingModule();

      const left = await setup(BracketComponent, {
        tournament: tournamentOf(tournamentRunOf(1)),
        before: news,
      });
      expect(left.store.news()).toBe(2);
      left.fixture.destroy();
      expect(left.store.news()).toBeNull();
      expect(left.waits).toHaveLength(0);
    });

    it('is seen round by round on a phone', async () => {
      const { element, find, text, press } = await setup(BracketComponent, {
        phone: true,
        tournament: tournamentOf(tournamentRunOf(2, { battle: true })),
      });
      expect(find('[data-chip="3"]')!.getAttribute('aria-pressed')).toBe('true');
      expect(element.querySelectorAll('[data-battles] li')).toHaveLength(2);
      expect(text('[data-battle]')).toBe('Continue against Policeman Marcos');
      expect(snapshotHtml(find('[data-path]')!)).toMatchSnapshot();

      await press('[data-chip="1"]');
      expect(element.querySelectorAll('[data-battles] li')).toHaveLength(8);
      expect(find('[data-path]')).toBeNull();
      await press('[data-chip="4"]');
      expect(text('[data-battles]')).toBe('To be decided vs To be decided');
    });

    it('leads to the way in without a tournament', async () => {
      const { byUrl } = await setup(BracketComponent, { tournament: tournamentOf() });
      expect(byUrl).toHaveBeenCalledWith('/battles/tournament', { replaceUrl: true });
    });
  });
});
