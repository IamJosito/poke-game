import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Gyms } from '../models/gym.model';
import { GYMS_URL } from '../services/gym.service';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { GymStore } from '../store/gym.store';
import {
  championsOf,
  gymsOf,
  gymWinOf,
  hardGymsOf,
  LEADERS_BY_MEDAL,
  runOf,
  weeklyOf,
} from '../testing/gyms';
import { snapshotHtml } from '../testing/html';
import { settle } from '../testing/inventory';
import { ASH_SESSION, storeSession } from '../testing/session';
import { LeadersComponent } from './leaders.component';

describe('LeadersComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup({
    gyms = gymsOf('falkner', 'cheren', 'brock') as Gyms | null,
    loggedIn = true,
    phone = false,
    hard = false,
  } = {}) {
    storeSession(loggedIn ? ASH_SESSION : null);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PHONE_SCREEN, useValue: () => phone },
      ],
    });
    const router = TestBed.inject(Router);
    if (hard) {
      await router.navigateByUrl('/?difficulty=hard');
    }
    const fixture = TestBed.createComponent(LeadersComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    const answer = async (body: Gyms | null) => {
      const request = http.expectOne(GYMS_URL);
      if (body) {
        request.flush(body);
      } else {
        request.flush('boom', { status: 500, statusText: 'Error' });
      }
      await settle();
      await fixture.whenStable();
    };
    if (loggedIn) {
      await answer(gyms);
    }
    const element = fixture.nativeElement as HTMLElement;
    const find = <T extends HTMLElement>(selector: string) => element.querySelector<T>(selector);
    const text = (selector: string) => find(selector)?.textContent?.replace(/\s+/g, ' ').trim();
    const choose = async (id: string) => {
      find(`[data-leader="${id}"]`)!.click();
      await fixture.whenStable();
    };
    const press = async (selector: string) => {
      find(selector)!.click();
      await settle();
      await fixture.whenStable();
    };
    return { fixture, http, element, find, text, choose, answer, press, router };
  }

  it('shows the eight medals with their leaders, and the next one to beat', async () => {
    const { element, find, text } = await setup();
    const states = [...element.querySelectorAll('[data-tier]')].map((tier) =>
      tier.getAttribute('data-state'),
    );

    expect(states).toEqual(['won', 'open', ...Array(6).fill('locked')]);
    expect(element.querySelectorAll('[data-leader]')).toHaveLength(40);
    expect(element.querySelectorAll('[data-beaten]')).toHaveLength(3);
    expect(find('[data-leader][aria-pressed=true]')!.getAttribute('aria-label')).toBe(
      'Misty, Water type, level 17 to 21',
    );
    expect(text('[data-leader-card] h2')).toBe('Misty');
    expect(text('[data-text]')).toBe('The first win gives the badge and a big prize.');
    expect(find('[data-choose-team]')!.getAttribute('href')).toBe('/leaders/misty/team');
    // What cannot be played yet leads nowhere
    expect(text('[data-league]')).toContain('With the 8 badges');
    expect(find('[data-league] a, [data-league] button')).toBeNull();
    expect(find('[data-hard]')!.getAttribute('aria-label')).toBe('Hard, locked');
    expect(snapshotHtml(find('[data-tier="1"]')!)).toMatchSnapshot();
    expect(snapshotHtml(find('[data-leader-card]')!)).toMatchSnapshot();
  });

  it('shows the weekly challenge over the leaders, only when there is one', async () => {
    const { find } = await setup({ gyms: { ...gymsOf('brock'), weekly: weeklyOf() } });
    expect(find('app-weekly-card')!.textContent).toContain('Weekly challenge');
  });

  it('has no weekly challenge without its upgrade', async () => {
    const { find } = await setup();
    expect(find('app-weekly-card')).toBeNull();
  });

  it('keeps the weekly challenge to the normal league', async () => {
    const gyms = { ...hardGymsOf(), weekly: weeklyOf() };
    const { find } = await setup({ gyms, hard: true });
    expect(find('[data-leader-card]')).not.toBeNull();
    expect(find('app-weekly-card')).toBeNull();
  });

  it('offers to repeat a leader already beaten', async () => {
    const { find, text, choose } = await setup();
    await choose('brock');

    expect(find('[data-leader="brock"]')!.getAttribute('aria-label')).toContain(', beaten');
    expect(text('[data-choose-team]')).toBe('Battle again');
    expect(text('[data-text]')).toContain('experience and some money');
  });

  it('tells apart another leader of a medal already won', async () => {
    const { text, choose } = await setup();
    await choose('roxanne');
    expect(text('[data-text]')).toContain('You already have this badge');
    expect(text('[data-choose-team]')).toBe('Choose team');
  });

  it('says what a locked medal needs, with no way in', async () => {
    const { find, text, choose } = await setup();
    await choose('lt-surge');

    expect(text('[data-text]')).toBe('Beat a leader of badge 2 first.');
    expect(find('[data-choose-team]')).toBeNull();
    expect(find<HTMLButtonElement>('[data-locked]')!.disabled).toBe(true);
  });

  it('keeps the card over the list on phones, with everything in it', async () => {
    const { find } = await setup({ phone: true });
    expect(snapshotHtml(find('[data-leader-card]')!)).toMatchSnapshot();
  });

  it('tells what the eight medals open, once', async () => {
    const context = await setup({ gyms: gymsOf(...LEADERS_BY_MEDAL) });
    const { fixture, element, find, text } = context;
    expect(find('[data-all-medals]')).toBeNull();
    expect(text('[data-league]')).toContain('Five battles in a row');

    TestBed.inject(GymStore).won(
      'giovanni',
      gymWinOf({ medal: null, opened: null, allMedals: true }),
    );
    await fixture.whenStable();
    expect(
      [...element.querySelectorAll('[data-opens]')].map((item) => item.getAttribute('data-opens')),
    ).toEqual(['league', 'hard', 'tournament']);
    expect(text('[data-all-medals]')).not.toContain('Coming soon');
    expect(snapshotHtml(find('[data-all-medals]')!)).toMatchSnapshot();

    find('[data-go-on]')!.click();
    await fixture.whenStable();
    expect(find('[data-all-medals]')).toBeNull();
    // On to what they open
    expect(find('[data-league]')!.getAttribute('aria-pressed')).toBe('true');
  });

  it('starts with the league once it is open, and goes back to a leader', async () => {
    const { find, text, choose } = await setup({ gyms: championsOf() });
    expect(find('[data-league]')!.getAttribute('aria-pressed')).toBe('true');
    expect(find('[data-leader][aria-pressed=true]')).toBeNull();
    expect(text('[data-league]')).toContain('Open!');
    expect(text('[data-league-card]')).toContain('Minimum level50');
    expect(find('[data-enter-league]')!.getAttribute('href')).toBe('/leaders/league/team');
    expect(snapshotHtml(find('[data-league-card]')!)).toMatchSnapshot();

    await choose('brock');
    expect(find('[data-league-card]')).toBeNull();
    expect(text('[data-leader-card] h2')).toBe('Brock');
    find('[data-league]')!.click();
    TestBed.tick();
    expect(find('[data-league-card]')).not.toBeNull();
  });

  it.each([false, true])('goes on with a league left halfway (phone: %s)', async (phone) => {
    const { find, text } = await setup({ gyms: championsOf(runOf({ wins: 2 })), phone });
    expect(text('[data-league]')).toContain('2 of 5 beaten');
    expect(text('[data-league]')).toContain('Halfway');
    expect(text('[data-league-card]')).toContain('Your progress is saved');
    expect(text('[data-enter-league]')).toBe('Continue');
    expect(find('[data-enter-league]')!.getAttribute('href')).toBe('/leaders/league');
  });

  it('tells what repeating the league gives', async () => {
    const { text } = await setup({ gyms: championsOf(null, 1) });
    expect(text('[data-league-card]')).toContain('Winning again gives experience');
  });

  it('asks a visitor to log in', async () => {
    const { find, http } = await setup({ loggedIn: false });
    http.expectNone(GYMS_URL);
    expect(find('[data-guest]')!.textContent).toContain('Log in to challenge the leaders');
  });

  it('tries again when the leaders could not be loaded', async () => {
    const { find, answer } = await setup({ gyms: null });
    find('[data-retry]')!.click();
    await answer(gymsOf());
    expect(find('[data-leader][aria-pressed=true]')!.getAttribute('data-leader')).toBe('brock');
  });

  describe('in hard', () => {
    it.each([false, true])(
      'says what is missing before the 8 medals (phone: %s)',
      async (phone) => {
        const gyms = gymsOf(...LEADERS_BY_MEDAL.slice(0, 7));
        const { find, text, press, router } = await setup({ gyms, phone });
        await press('[data-hard]');

        expect(router.url).toBe('/?difficulty=hard');
        expect(find('[data-hard]')!.getAttribute('aria-pressed')).toBe('true');
        expect(text('[data-count]')).toBe('7 / 8 badges');
        expect(find('[data-leaders]')).toBeNull();
        expect(snapshotHtml(find('[data-hard-closed]')!)).toMatchSnapshot();

        await press('[data-normal]');
        expect(router.url).toBe('/');
        expect(find('[data-leaders]')).not.toBeNull();
      },
    );

    it('lists the same leaders at level 50, with medals of its own', async () => {
      const { element, find, text, choose } = await setup({
        gyms: hardGymsOf(['brock']),
        hard: true,
      });
      const states = [...element.querySelectorAll('[data-tier]')].map((tier) =>
        tier.getAttribute('data-state'),
      );

      expect(states).toEqual(['won', 'open', ...Array(6).fill('locked')]);
      expect(find('[data-hard]')!.getAttribute('aria-label')).toBeNull();
      expect(find('[data-hard] svg')).toBeNull();
      expect(element.querySelectorAll('[data-beaten]')).toHaveLength(1);
      const misty = find('[data-leader="misty"]')!;
      expect(misty.getAttribute('aria-label')).toBe('Misty, Water type, level 50');
      expect(misty.textContent).toContain('Lv. 50');
      expect(text('[data-text]')).toBe(
        'The first win gives the badge and a better reward than in normal.',
      );
      expect(find('[data-choose-team]')!.getAttribute('href')).toBe(
        '/leaders/misty/team?difficulty=hard',
      );
      expect(text('[data-league]')).toContain('With the 8 badges');
      expect(snapshotHtml(find('[data-leader-card]')!)).toMatchSnapshot();

      await choose('roark');
      expect(TestBed.inject(GymStore).seen('hard')).toBe('roark');
      expect(TestBed.inject(GymStore).seen()).toBeNull();
    });

    it('goes back to the list of each one where it was left', async () => {
      const { find, press, choose } = await setup({ gyms: hardGymsOf(['brock']) });
      await choose('erika');
      await press('[data-hard]');
      const chosen = () => find('[data-leader][aria-pressed=true]')?.getAttribute('data-leader');
      expect(chosen()).toBe('misty');
      await press('[data-normal]');
      expect(chosen()).toBe('erika');
    });

    it.each([
      [null, '/leaders/league/team?difficulty=hard', 'Maximum level50'],
      [runOf({ wins: 3 }), '/leaders/league?difficulty=hard', '3 of 5 beaten'],
    ])('leads to its own league', async (run, link, told) => {
      const { find, text } = await setup({ gyms: hardGymsOf(LEADERS_BY_MEDAL, run), hard: true });
      expect(find('[data-enter-league]')!.getAttribute('href')).toBe(link);
      expect(text('[data-league-card]')).toContain(told);
    });
  });
});
