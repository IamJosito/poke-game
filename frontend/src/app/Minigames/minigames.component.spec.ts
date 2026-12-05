import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AUTH_URL } from '../services/auth.service';
import { CAPTURES_URL } from '../services/capture.service';
import { FIRST_GENERATION_URL } from '../services/pokemon.service';
import { CaptureStore } from '../store/capture.store';
import { snapshotHtml } from '../testing/html';
import { pokemonListResponse } from '../testing/pokemon';
import { storeSession } from '../testing/session';
import { logOutFromTrainerMenu } from '../testing/trainer-menu';
import { MinigamesComponent } from './minigames.component';

describe('MinigamesComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    storeSession();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  function setup() {
    const fixture = TestBed.createComponent(MinigamesComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(CAPTURES_URL).flush({ pokemonIds: [] });
    http.expectOne(`${AUTH_URL}/me`).flush({ id: 1, username: 'ash' });
    const element = fixture.nativeElement as HTMLElement;
    return { fixture, element, http };
  }

  it('offers the capture minigame and announces the upcoming ones', async () => {
    const { fixture, element, http } = setup();
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse('bulbasaur'));
    await fixture.whenStable();

    expect(element.querySelector('app-circle-catch')).not.toBeNull();
    expect(element.querySelectorAll('li')).toHaveLength(2);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('lets the user retry failed requests, and log out', async () => {
    const { fixture, element, http } = setup();
    const retry = () => {
      element.querySelector<HTMLButtonElement>('app-circle-catch p-button button')!.click();
      TestBed.tick();
    };

    http.expectOne(FIRST_GENERATION_URL).flush('boom', { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    retry();
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse('bulbasaur'));

    TestBed.inject(CaptureStore).reload();
    TestBed.tick();
    http.expectOne(CAPTURES_URL).flush('boom', { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('captures');
    retry();
    http.expectOne(CAPTURES_URL).flush({ pokemonIds: [] });

    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    logOutFromTrainerMenu(element);
    http.expectOne(`${AUTH_URL}/logout`).flush(null, { status: 204, statusText: 'No Content' });
  });
});
