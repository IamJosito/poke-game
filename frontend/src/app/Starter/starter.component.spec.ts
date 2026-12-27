import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { PokemonCopy } from '../models/capture.model';
import { CAPTURES_URL } from '../services/capture.service';
import { POKEMON_LIST_URL } from '../services/pokemon.service';
import { SessionStorageService } from '../services/session-storage.service';
import { STARTER_URL } from '../services/starter.service';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { NO_MOTION } from '../shared/reduced-motion';
import { ToastService } from '../shared/Toast/toast.service';
import { SoundService } from '../sound/sound.service';
import { StarterStore } from '../store/starter.store';
import { capturesOf, copyOf } from '../testing/captures';
import { snapshotHtml } from '../testing/html';
import { fakeImages } from '../testing/image';
import { settle } from '../testing/inventory';
import { ASH_SESSION, storeSession } from '../testing/session';
import { STARTER_OPTIONS, starterChoice } from '../testing/starter';
import { spriteUrl } from '../transformer/pokemon.transformer';
import { OPENS, StarterComponent } from './starter.component';

const NAMES = new Map([
  [1, 'bulbasaur'],
  [4, 'charmander'],
  [7, 'squirtle'],
  [387, 'turtwig'],
  [390, 'chimchar'],
  [393, 'piplup'],
]);

describe('StarterComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  async function setup({ phone = false, still = false, images = true } = {}) {
    storeSession(ASH_SESSION);
    const fake = fakeImages({ automatic: images });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        fake.provider,
        { provide: PHONE_SCREEN, useValue: () => phone },
        { provide: NO_MOTION, useValue: () => still },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const known = TestBed.inject(StarterStore).whenKnown();
    http.expectOne(STARTER_URL).flush(starterChoice(false));
    await known;
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const play = vi.spyOn(TestBed.inject(SoundService), 'play').mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(StarterComponent);
    const element = fixture.nativeElement as HTMLElement;
    const stable = async () => {
      fixture.detectChanges();
      await settle();
      fixture.detectChanges();
    };
    fixture.detectChanges();
    http.expectOne(POKEMON_LIST_URL).flush({
      results: Array.from({ length: 501 }, (_, index) => ({
        name: NAMES.get(index + 1) ?? `mon-${index + 1}`,
        url: `https://pokeapi.co/api/v2/pokemon-species/${index + 1}/`,
      })),
    });
    http.match(CAPTURES_URL).forEach((request) => request.flush(capturesOf([])));
    await stable();
    if (images) {
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(element.querySelector('[data-starter]')).not.toBeNull();
      });
    }
    const find = <T extends HTMLElement>(selector: string) => element.querySelector<T>(selector);
    const text = (selector: string) => find(selector)?.textContent?.replace(/\s+/g, ' ').trim();
    const click = async (selector: string) => {
      find(selector)!.click();
      await stable();
    };
    const pick = async (id: number, region = 0) => {
      await click(`[data-region="${region}"]`);
      await click(`[data-starter="${id}"]`);
      await click('[data-choose]');
    };
    const answer = async (overrides: Partial<PokemonCopy> = {}) => {
      const copy = copyOf({ id: 9, pokemonId: 387, box: null, slot: null, teamSlot: 0 });
      http
        .expectOne({ method: 'POST', url: STARTER_URL })
        .flush({ copy: { ...copy, ...overrides }, place: overrides.box ? 'BOX' : 'TEAM' });
      await stable();
    };
    return {
      fixture,
      element,
      http,
      find,
      text,
      click,
      pick,
      answer,
      stable,
      navigate,
      play,
      fake,
    };
  }

  const places = (element: HTMLElement) =>
    [...element.querySelectorAll('[data-starter]')].map((starter) => [
      starter.getAttribute('data-starter'),
      /starter-(\w+)/.exec(starter.className)![1],
    ]);

  it('waits in white for the fifteen sprites, and then shows three silhouettes', async () => {
    const { element, find, stable, text, fake } = await setup({ images: false });
    expect(find('[data-waiting]')).not.toBeNull();
    expect(places(element)).toEqual([]);
    expect(fake.urls()).toEqual(STARTER_OPTIONS.map(spriteUrl));

    fake.images.forEach((image) => image.load());
    await stable();
    expect(find('[data-waiting]')).toBeNull();
    expect(places(element)).toEqual([
      ['1', 'left'],
      ['4', 'middle'],
      ['7', 'right'],
    ]);
    expect(text('.caption')).toBe('Who will go with you?Tap a silhouette to see it.');
    expect(find<HTMLButtonElement>('[data-choose]')!.disabled).toBe(true);
    expect(snapshotHtml(find('[data-choosing]')!)).toMatchSnapshot();
  });

  it('brings the chosen one forward, in the colours of its type', async () => {
    const { element, find, click, text } = await setup();
    await click('[data-starter="4"]');
    expect(places(element)).toEqual([
      ['1', 'left'],
      ['4', 'front'],
      ['7', 'right'],
    ]);
    expect([...find('.stage')!.classList]).toEqual(
      expect.arrayContaining(['stage-lit', 'stage-fire']),
    );
    expect(text('.caption')).toBe('Charmanderis a Fire-type Pokémon.');
    expect(text('[data-choose]')).toBe('Choose Charmander');

    await click('[data-starter="7"]');
    expect(places(element)).toEqual([
      ['1', 'left'],
      ['4', 'right'],
      ['7', 'front'],
    ]);

    // Another region starts from the silhouettes
    await click('[data-region="3"]');
    expect(places(element).map(([id]) => id)).toEqual(['387', '390', '393']);
    expect(find('.stage')!.className).toContain('stage-none');
  });

  it('chooses nothing until it is confirmed', async () => {
    const { find, click, pick, http, element } = await setup();
    await pick(387, 3);
    expect(find('app-confirm-dialog h2')!.textContent).toContain('Choose Turtwig?');
    expect(find('app-confirm-dialog .pg-well')!.textContent).toContain('Grass type · Lv. 5');

    await click('app-confirm-dialog [data-close-x]');
    expect(find('app-confirm-dialog')).toBeNull();
    http.expectNone({ method: 'POST', url: STARTER_URL });
    expect(element.querySelector('[data-choosing]')).not.toBeNull();
  });

  it('opens the Poké Ball and tells what came out', async () => {
    const { fixture, find, pick, text, play, http } = await setup();
    await pick(387, 3);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    find('app-confirm-dialog [data-confirm]')!.click();
    fixture.detectChanges();
    const request = http.expectOne({ method: 'POST', url: STARTER_URL });
    expect(request.request.body).toEqual({ pokemonId: 387 });
    expect(text('.pg-say')).toBe('The Poké Ball is opening!');
    // Nothing to skip to until the server says what comes out
    expect(find<HTMLButtonElement>('[data-skip]')!.disabled).toBe(true);
    expect(find('.ball-opens')).toBeNull();

    const copy = copyOf({ id: 9, pokemonId: 387, box: null, slot: null, teamSlot: 0 });
    request.flush({ copy, place: 'TEAM' });
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
    expect(find('.ball-opens')).not.toBeNull();
    await vi.advanceTimersByTimeAsync(OPENS - 1);
    fixture.detectChanges();
    expect(find('[data-result]')).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    fixture.detectChanges();

    const sounds = play.mock.calls.map(([sound]) => sound);
    expect(sounds.filter((sound) => sound !== 'select')).toEqual([
      'cry',
      'shake',
      'shake',
      'ballOpen',
      'jRaro',
    ]);
    expect(find('.comes-out')).not.toBeNull();
    expect(find('[data-shiny]')).toBeNull();
    expect(text('[data-result] dl')).toBe('Level5TypeGrassRegionSinnohColor Normal');
    expect(find('[data-start]')!.getAttribute('href')).toBe('/');
    expect(find('[data-see]')!.getAttribute('href')).toBe('/box/9');
    expect(TestBed.inject(StarterStore).chosen()).toBe(true);
    expect(snapshotHtml(find('app-game-frame')!)).toMatchSnapshot();
  });

  it('can be skipped, and tells a shiny one and where it is when the team was full', async () => {
    const { find, click, pick, answer, text, play } = await setup({ phone: true });
    await pick(387, 3);
    await click('app-confirm-dialog [data-confirm]');
    await answer({ shiny: true, box: 41, slot: 0, teamSlot: null });
    expect(find('[data-result]')).toBeNull();

    await click('[data-skip]');
    expect(find('.comes-out')).toBeNull();
    expect(text('[data-shiny]')).toBe('Shiny!');
    expect(find('.star')).not.toBeNull();
    expect(find('[data-came-out] img')!.getAttribute('alt')).toBe('Shiny Turtwig');
    expect(text('[data-result] p')).toContain('It is in Box 41.');
    expect(play).toHaveBeenLastCalledWith('shiny');
    // The game takes the whole phone, with no way back
    expect(find('app-screen')).toBeNull();
    expect(find('[data-testid="back"]')).toBeNull();
  });

  it('goes straight to the end when nothing may move', async () => {
    const { find, click, pick, answer } = await setup({ still: true });
    await pick(387, 3);
    await click('app-confirm-dialog [data-confirm]');
    await answer();
    expect(find('[data-result]')).not.toBeNull();
    expect(find('.comes-out')).toBeNull();
  });

  it('goes back to the stage when it fails, and to the main menu when it was already chosen', async () => {
    const { find, click, pick, http, stable, navigate } = await setup();
    const error = vi.spyOn(TestBed.inject(ToastService), 'error');
    await pick(387, 3);
    await click('app-confirm-dialog [data-confirm]');
    http
      .expectOne({ method: 'POST', url: STARTER_URL })
      .flush('boom', { status: 500, statusText: 'Error' });
    await stable();
    expect(error).toHaveBeenLastCalledWith('The Pokémon could not be chosen. Try again.');
    expect(find('[data-starter="387"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(navigate).not.toHaveBeenCalled();

    await click('[data-choose]');
    await click('app-confirm-dialog [data-confirm]');
    http
      .expectOne({ method: 'POST', url: STARTER_URL })
      .flush({ code: 'STARTER_CHOSEN' }, { status: 409, statusText: 'Conflict' });
    await stable();
    expect(error).toHaveBeenLastCalledWith('You had already chosen your starter Pokémon.');
    expect(navigate).toHaveBeenCalledExactlyOnceWith('/');
    expect(TestBed.inject(StarterStore).pending()).toBe(false);
  });

  it('leaves with the session', async () => {
    const { stable, navigate } = await setup();
    TestBed.inject(SessionStorageService).clear();
    await stable();
    expect(navigate).toHaveBeenCalledWith('/');
  });
});
