import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Gyms } from '../models/gym.model';
import { GYMS_URL } from '../services/gym.service';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { GymStore } from '../store/gym.store';
import { gymsOf, gymWinOf, LEADERS_BY_MEDAL } from '../testing/gyms';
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
    return { fixture, http, element, find, text, choose, answer };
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
    expect(find<HTMLButtonElement>('[data-hard]')!.disabled).toBe(true);
    expect(snapshotHtml(find('[data-tier="1"]')!)).toMatchSnapshot();
    expect(snapshotHtml(find('[data-leader-card]')!)).toMatchSnapshot();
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
    expect(text('[data-league]')).toContain('Coming soon');

    TestBed.inject(GymStore).won(
      'giovanni',
      gymWinOf({ medal: null, opened: null, allMedals: true }),
    );
    await fixture.whenStable();
    expect(
      [...element.querySelectorAll('[data-opens]')].map((item) => item.getAttribute('data-opens')),
    ).toEqual(['league', 'hard', 'tournament']);
    expect(find('[data-opens] a, [data-opens] button')).toBeNull();
    expect(snapshotHtml(find('[data-all-medals]')!)).toMatchSnapshot();

    find('[data-go-on]')!.click();
    await fixture.whenStable();
    expect(find('[data-all-medals]')).toBeNull();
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
});
