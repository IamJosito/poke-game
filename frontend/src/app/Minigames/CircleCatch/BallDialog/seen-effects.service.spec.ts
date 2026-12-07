import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { SessionStorageService } from '../../../services/session-storage.service';
import { settle } from '../../../testing/inventory';
import { ASH_SESSION, storeSession } from '../../../testing/session';
import { BALLS } from '../balls/ball-catalog';
import { DEFAULT_EFFECTS } from './ball-effects';
import { EFFECTS_URL, SEEN_EFFECTS_KEY, SeenEffectsService } from './seen-effects.service';

describe('SeenEffectsService', () => {
  afterEach(() => localStorage.clear());

  const safari = BALLS.find(({ name }) => name === 'safari-ball')!.animation;
  const SAFARI_EFFECTS = ['flight.lob', 'impact.quake', 'burst.rain'];

  function setup(stored: string[] = []) {
    localStorage.setItem(SEEN_EFFECTS_KEY, JSON.stringify(stored));
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const seen = TestBed.inject(SeenEffectsService);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    return { seen, http, keys: () => [...seen.seen()] };
  }

  it('keeps the effects of a visitor in this browser only', async () => {
    storeSession(null);
    const { seen, http, keys } = setup();

    seen.see([safari]);
    await settle();

    expect(keys()).toEqual([...DEFAULT_EFFECTS, ...SAFARI_EFFECTS]);
    http.expectNone(EFFECTS_URL);
  });

  it('brings the effects of the account, and gives it those seen here before', async () => {
    storeSession();
    const { http, keys } = setup(['impact.quake']);

    http.expectOne({ method: 'GET', url: EFFECTS_URL }).flush({ effects: ['burst.rain'] });
    await settle();
    const told = http.expectOne({ method: 'POST', url: EFFECTS_URL });
    expect(told.request.body).toEqual({
      effects: [...DEFAULT_EFFECTS, 'impact.quake'].filter((key) => key !== 'burst.rain'),
    });
    told.flush({ effects: [...DEFAULT_EFFECTS, 'impact.quake', 'burst.rain'].sort() });
    await settle();

    expect(keys()).toEqual([...DEFAULT_EFFECTS, 'impact.quake', 'burst.rain']);
    expect(JSON.parse(localStorage.getItem(SEEN_EFFECTS_KEY)!)).toEqual(keys());
  });

  it('asks nothing more when the account already has them all, and tells each new one', async () => {
    storeSession();
    const { seen, http, keys } = setup();
    http.expectOne(EFFECTS_URL).flush({ effects: [...DEFAULT_EFFECTS] });
    await settle();
    http.expectNone({ method: 'POST', url: EFFECTS_URL });

    seen.see([safari]);
    const told = http.expectOne({ method: 'POST', url: EFFECTS_URL });
    expect(told.request.body).toEqual({ effects: SAFARI_EFFECTS });
    // Nothing new: nothing is told
    seen.see([safari]);
    http.expectNone({ method: 'POST', url: EFFECTS_URL });
    // A failure keeps them here, for the next sync to tell
    told.flush('', { status: 500, statusText: 'Server Error' });
    await settle();
    expect(keys()).toEqual([...DEFAULT_EFFECTS, ...SAFARI_EFFECTS]);
  });

  it('shows the copy of this browser while offline', async () => {
    storeSession();
    const { http, keys } = setup(['impact.quake']);

    http.expectOne(EFFECTS_URL).error(new ProgressEvent('offline'));
    await settle();

    expect(keys()).toEqual([...DEFAULT_EFFECTS, 'impact.quake']);
  });

  it('forgets the effects of an account that logs out, and syncs the next one', async () => {
    storeSession();
    const { http, keys } = setup(['impact.quake']);
    http.expectOne(EFFECTS_URL).flush({ effects: [...DEFAULT_EFFECTS, 'impact.quake'] });
    await settle();
    const session = TestBed.inject(SessionStorageService);

    session.clear();
    TestBed.tick();
    expect(keys()).toEqual([...DEFAULT_EFFECTS]);
    expect(JSON.parse(localStorage.getItem(SEEN_EFFECTS_KEY)!)).toEqual([...DEFAULT_EFFECTS]);

    session.save({ ...ASH_SESSION, token: 'misty-token' });
    TestBed.tick();
    http.expectOne(EFFECTS_URL).flush({ effects: [...DEFAULT_EFFECTS, 'burst.rain'] });
    await settle();
    expect(keys()).toEqual([...DEFAULT_EFFECTS, 'burst.rain']);
  });
});
