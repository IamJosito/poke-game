import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { Gyms } from '../models/gym.model';
import { COPIES_URL } from '../services/capture.service';
import { GYMS_URL, LEAGUE_URL } from '../services/gym.service';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { ToastService } from '../shared/Toast/toast.service';
import { GymStore } from '../store/gym.store';
import { copyOf } from '../testing/captures';
import { championsOf, gymsOf, hardGymsOf, LEADERS_BY_MEDAL, routeOf, runOf } from '../testing/gyms';
import { snapshotHtml } from '../testing/html';
import { settle } from '../testing/inventory';
import { ASH_SESSION, storeSession } from '../testing/session';
import { LeagueTeamComponent } from './league-team.component';

const COPIES = [
  copyOf({ id: 1, pokemonId: 1, level: 60, box: null, slot: null, teamSlot: 0 }),
  copyOf({ id: 2, pokemonId: 2, level: 49, box: null, slot: null, teamSlot: 1 }),
  copyOf({ id: 3, pokemonId: 3, level: 50, slot: 0 }),
];

describe('LeagueTeamComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  async function setup({
    gyms = championsOf() as Gyms | null,
    phone = false,
    loggedIn = true,
    hard = false,
  } = {}) {
    storeSession(loggedIn ? ASH_SESSION : null);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PHONE_SCREEN, useValue: () => phone },
        { provide: ActivatedRoute, useValue: routeOf(hard ? { difficulty: 'hard' } : {}) },
      ],
    });
    const byUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(LeagueTeamComponent);
    const http = TestBed.inject(HttpTestingController);
    const stable = async () => {
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();
    };
    fixture.detectChanges();
    if (loggedIn) {
      http
        .expectOne(GYMS_URL)
        .flush(gyms ?? 'boom', gyms ? {} : { status: 500, statusText: 'Error' });
      await stable();
      http.match(COPIES_URL).forEach((one) => one.flush({ copies: COPIES, boxSize: 30, boxes: 3 }));
      await stable();
    }
    const element = fixture.nativeElement as HTMLElement;
    const find = <T extends HTMLElement>(selector: string) => element.querySelector<T>(selector);
    const text = (selector: string) => find(selector)?.textContent?.replace(/\s+/g, ' ').trim();
    const enter = async () => {
      find('[data-fight]')!.click();
      await stable();
      return http.expectOne(LEAGUE_URL);
    };
    return { http, byUrl, find, text, enter, stable, store: TestBed.inject(GymStore) };
  }

  it('enters with those that reach the level, once for the five battles', async () => {
    const { byUrl, find, text, enter, stable, store } = await setup();
    expect(text('[data-count]')).toBe('1 / 6');
    expect(text('[data-note]')).toContain('must reach level 50, the minimum for the five battles');
    expect(text('[data-fight]')).toBe('Enter');
    expect(snapshotHtml(find('app-league-facts')!)).toMatchSnapshot();

    const request = await enter();
    expect(request.request.body).toEqual({ team: [1] });
    expect(find<HTMLButtonElement>('[data-fight]')!.disabled).toBe(true);
    request.flush(runOf());
    await stable();
    expect(store.drawn()).toBe(true);
    expect(byUrl).toHaveBeenCalledWith('/leaders/league', { replaceUrl: true });
  });

  it('says it in fewer words on a phone', async () => {
    const { text } = await setup({ phone: true });
    expect(text('[data-against]')).toBe('All five battles · minimum level 50');
    expect(text('[data-note]')).toContain('You play the five battles with this team');
  });

  it('asks for the Pokémon again when one cannot go any more', async () => {
    const { http, enter, stable, byUrl } = await setup();
    const request = await enter();
    request.flush({ error: 'no', code: 'COPY_WORKING' }, { status: 409, statusText: 'Conflict' });
    await stable();
    expect(http.match(COPIES_URL)).toHaveLength(1);
    expect(TestBed.inject(ToastService).toasts()[0].message).toContain('Check your team');
    expect(byUrl).not.toHaveBeenCalled();
  });

  it('finds out that it was already in the league', async () => {
    const { http, enter, stable, byUrl } = await setup();
    const request = await enter();
    request.flush({ error: 'no', code: 'LEAGUE_RUNNING' }, { status: 409, statusText: 'Conflict' });
    await stable();
    http.expectOne(GYMS_URL).flush(championsOf(runOf()));
    await stable();
    expect(byUrl).toHaveBeenCalledWith('/leaders/league', { replaceUrl: true });
  });

  it.each([
    [gymsOf('brock'), '/leaders'],
    [championsOf(runOf()), '/leaders/league'],
  ])('cannot be reached by its address when it is not the moment', async (gyms, page) => {
    const { byUrl, find } = await setup({ gyms });
    expect(find('app-team-picker')).toBeNull();
    expect(byUrl).toHaveBeenCalledWith(page, { replaceUrl: true });
  });

  it('offers to log in or to try again', async () => {
    const { find } = await setup({ gyms: null });
    expect(find('[data-retry]')).not.toBeNull();
    TestBed.resetTestingModule();
    expect((await setup({ loggedIn: false })).find('[data-guest]')).not.toBeNull();
  });

  it('enters the hard one with those of any level', async () => {
    const gyms = hardGymsOf(LEADERS_BY_MEDAL);
    const { byUrl, text, enter, stable, store } = await setup({ gyms, hard: true });
    expect(text('[data-count]')).toBe('2 / 6');
    expect(text('[data-hard]')).toBe('Hard');
    expect(text('[data-chosen]')).toContain('60 → 50');
    expect(text('[data-note]')).toContain('Those above level 50 battle at level 50.');
    expect(text('app-league-facts')).toContain('Maximum level50');

    const request = await enter();
    expect(request.request.body).toEqual({ team: [1, 2], difficulty: 'hard' });
    request.flush(runOf());
    await stable();
    expect(store.drawn('hard')).toBe(true);
    expect(store.drawn()).toBe(false);
    expect(byUrl).toHaveBeenCalledWith('/leaders/league?difficulty=hard', { replaceUrl: true });
  });

  it('asks again when the hard mode was closed', async () => {
    const gyms = hardGymsOf(LEADERS_BY_MEDAL);
    const { http, byUrl, text, enter, stable } = await setup({ gyms, hard: true, phone: true });
    expect(text('[data-against]')).toBe('All five battles · level 50 at most');
    expect(text('[data-note]')).toContain('go down to 50');
    const request = await enter();
    request.flush({ error: 'no', code: 'HARD_CLOSED' }, { status: 409, statusText: 'Conflict' });
    await stable();
    http.expectOne(GYMS_URL).flush(gymsOf());
    await stable();
    expect(byUrl).toHaveBeenCalledWith('/leaders?difficulty=hard', { replaceUrl: true });
  });
});
