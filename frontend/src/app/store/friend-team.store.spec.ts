import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { FRIEND_TEAMS_URL } from '../services/friend-team.service';
import { SessionStorageService } from '../services/session-storage.service';
import { FIRE_TEAM, GRASS_TEAM } from '../testing/friend-teams';
import { ASH_SESSION, storeSession } from '../testing/session';
import { FriendTeamStore } from './friend-team.store';

describe('FriendTeamStore', () => {
  afterEach(() => localStorage.clear());

  function setup() {
    storeSession(ASH_SESSION);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    return {
      store: TestBed.inject(FriendTeamStore),
      http: TestBed.inject(HttpTestingController),
      session: TestBed.inject(SessionStorageService),
    };
  }

  it('keeps the teams it knew when they cannot be loaded again', async () => {
    const { store, http } = setup();
    const first = store.load();
    http.expectOne(FRIEND_TEAMS_URL).flush({ teams: [FIRE_TEAM], limit: 8 });
    await first;
    const second = store.load();
    http.expectOne(FRIEND_TEAMS_URL).flush(null, { status: 500, statusText: 'Server Error' });
    await second;

    expect(store.status()).toBe('loaded');
    expect(store.teams()).toEqual([FIRE_TEAM]);
  });

  it('takes a team that was not there any more as deleted', async () => {
    const { store, http } = setup();
    const loading = store.load();
    http.expectOne(FRIEND_TEAMS_URL).flush({ teams: [FIRE_TEAM, GRASS_TEAM], limit: 8 });
    await loading;
    const removing = store.remove(1);
    http.expectOne(`${FRIEND_TEAMS_URL}/1`).flush(null, { status: 404, statusText: 'Not Found' });

    expect(await removing).toBe(true);
    expect(store.teams()).toEqual([GRASS_TEAM]);
  });

  it('forgets the teams with the session, and an answer that was for it', async () => {
    const { store, http, session } = setup();
    const loading = store.load();
    http.expectOne(FRIEND_TEAMS_URL).flush({ teams: [FIRE_TEAM], limit: 8 });
    await loading;
    const late = store.load();
    session.clear();
    TestBed.tick();
    http.expectOne(FRIEND_TEAMS_URL).flush({ teams: [FIRE_TEAM], limit: 8 });
    await late;

    expect(store.teams()).toEqual([]);
    expect(store.status()).toBe('loading');
    await store.load();
    http.expectNone(FRIEND_TEAMS_URL);
  });
});
