import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CAPTURES_URL } from '../services/capture.service';
import { FARM_URL } from '../services/farm.service';
import { flushDaycare, pairOf } from '../testing/daycare';
import { flushFarm } from '../testing/farm';
import { flushMine } from '../testing/mine';
import { snapshotHtml } from '../testing/html';
import { AuthStore } from '../store/auth.store';
import { ASH_SESSION, storeSession } from '../testing/session';
import { IdleComponent } from './idle.component';

describe('IdleComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup(loggedIn: boolean, ready = false) {
    storeSession(loggedIn ? ASH_SESSION : null);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(IdleComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    if (loggedIn) {
      await flushFarm(http);
      await flushMine(http);
      await flushDaycare(http, { pairs: ready ? [pairOf('ready')] : [] });
      http.expectOne(CAPTURES_URL).flush({ captures: [] });
    }
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    return { element, http, main: element.querySelector('main')! };
  }

  it('offers the farm, the mine and the daycare, with the hunt to come', async () => {
    const { main } = await setup(true);

    // The back button of the title comes first
    expect([...main.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual([
      '/',
      '/idle/farm',
      '/idle/mine',
      '/idle/daycare',
    ]);
    expect(snapshotHtml(main)).toMatchSnapshot();
  });

  it('asks visitors to log in', async () => {
    const { main, http } = await setup(false);

    expect(main.querySelector('[data-zone]')).toBeNull();
    expect(main.querySelector('[data-guest]')!.textContent).toContain(
      'Log in to gather materials.',
    );
    const logIn = vi
      .spyOn(TestBed.inject(AuthStore), 'openLogin')
      .mockImplementation(() => undefined);
    main.querySelector<HTMLButtonElement>('[data-guest] button')!.click();
    expect(logIn).toHaveBeenCalled();
    http.expectNone(FARM_URL);
  });

  it('tells a user how many trees are ready', async () => {
    const { main } = await setup(true);

    expect(main.querySelector('[data-ready]')?.textContent?.trim()).toBe('2 of 7 ready');
  });

  it('tells a user that an egg is ready', async () => {
    const { main } = await setup(true, true);

    expect(main.querySelector('[data-egg-ready]')?.textContent?.trim()).toBe('Egg ready');
  });
});
