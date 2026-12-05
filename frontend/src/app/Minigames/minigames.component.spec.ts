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

  function setup(captured: number[] = []) {
    const fixture = TestBed.createComponent(MinigamesComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(CAPTURES_URL).flush({ pokemonIds: captured });
    http.expectOne(`${AUTH_URL}/me`).flush({ id: 1, username: 'ash' });
    const element = fixture.nativeElement as HTMLElement;
    const button = (label: string) =>
      [...element.querySelectorAll('button')].find((b) => b.textContent?.trim() === label);
    const load = async (...names: string[]) => {
      http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse(...names));
      await fixture.whenStable();
    };
    const click = async (label: string) => {
      button(label)!.click();
      await fixture.whenStable();
    };

    const text = () => element.querySelector('app-wild-encounter')!.textContent!;

    return { fixture, element, http, button, load, click, text };
  }

  it('offers the encounter and announces the upcoming games', async () => {
    const { element, load } = setup();
    await load('bulbasaur');

    expect(element.querySelectorAll('li')).toHaveLength(3);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('catches a wild pokemon', async () => {
    const { fixture, element, http, button, load, click, text } = setup();
    await load('bulbasaur');

    await click('Search the tall grass');
    expect(text()).toContain('A wild ??? appeared!');
    button('Throw Poké Ball')!.click();
    TestBed.tick();
    expect(button('Throw Poké Ball')!.disabled).toBe(true);
    http.expectOne(`${CAPTURES_URL}/1`).flush({ pokemonId: 1 });
    await vi.waitFor(() => expect(text()).toContain('Gotcha! Bulbasaur was caught!'));
    await fixture.whenStable();

    expect(button('Look for another')).toBeUndefined();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('looks for a different uncaught pokemon', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const { element, load, click } = setup([1]);
    await load('bulbasaur', 'ivysaur', 'venusaur');
    const shown = () => element.querySelector('app-pokemon-artwork img')!.getAttribute('src');

    await click('Search the tall grass');
    expect(shown()).toContain('/2.png');
    await click('Look for another');
    expect(shown()).toContain('/3.png');
  });

  it('keeps the wild pokemon when the capture cannot be saved', async () => {
    const { fixture, element, http, button, load, click, text } = setup();
    await load('bulbasaur');

    await click('Search the tall grass');
    await click('Look for another');
    button('Throw Poké Ball')!.click();
    http.expectOne(`${CAPTURES_URL}/1`).flush('boom', { status: 500, statusText: 'Error' });
    await vi.waitFor(() =>
      expect(element.querySelector('[role="alert"]')?.textContent).toContain('Could not save'),
    );
    await fixture.whenStable();

    expect(text()).toContain('A wild ??? appeared!');
  });

  it('celebrates when there is nothing left to catch', async () => {
    const { load, text } = setup([1]);
    await load('bulbasaur');

    expect(text()).toContain('You caught them all!');
  });

  it('lets the user retry failed requests, and log out', async () => {
    const { fixture, element, http, button } = setup();
    const retry = () => {
      element.querySelector<HTMLButtonElement>('app-wild-encounter p-button button')!.click();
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
