import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PokemonCopy } from '../../models/capture.model';
import { CAPTURES_URL, COPIES_URL } from '../../services/capture.service';
import { GUEST_PROGRESS_KEY } from '../../services/guest-progress.service';
import { ToastService } from '../../shared/Toast/toast.service';
import { PHONE_SCREEN } from '../../shared/phone-screen';
import { SoundService } from '../../sound/sound.service';
import { CaptureStore } from '../../store/capture.store';
import { copyOf } from '../../testing/captures';
import { snapshotHtml } from '../../testing/html';
import { storeSession } from '../../testing/session';
import { loadCatalog } from '../../catalog/pokedex-catalog';
import { cryUrl, PokemonDataComponent } from './pokemon-data';

const BULBASAUR = {
  id: 1,
  name: 'bulbasaur',
  displayName: 'Bulbasaur',
  artworkUrl: '',
  spriteUrl: '',
};

/** A copy with a nature that raises one stat and lowers another */
const COPY: PokemonCopy = copyOf({
  id: 7,
  pokemonId: 1,
  level: 60,
  experience: 6430,
  experienceToNext: 4551,
  nature: 'modest',
  ability: 'overgrow',
  gender: 'male',
  moves: [
    { id: 'vine-whip', pp: 25 },
    { id: 'tackle', pp: 35 },
  ],
  stats: {
    hp: 184,
    attack: 111,
    defense: 117,
    specialAttack: 204,
    specialDefense: 125,
    speed: 167,
    total: 908,
  },
  originalTrainer: 'ash',
  currentTrainer: 'ash',
  seal: 'seal-7',
});

describe('PokemonDataComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  async function setup(options: { loggedIn?: boolean; muted?: boolean; phone?: boolean } = {}) {
    storeSession(options.loggedIn ? undefined : null);
    if (!options.loggedIn) {
      localStorage.setItem(GUEST_PROGRESS_KEY, JSON.stringify({ copies: [COPY], trainer: {} }));
    }
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PHONE_SCREEN, useValue: () => options.phone ?? false },
      ],
    });
    const sound = TestBed.inject(SoundService);
    sound.update({ muted: options.muted ?? false });
    const cry = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    const fixture = TestBed.createComponent(PokemonDataComponent);
    fixture.componentRef.setInput('copy', COPY);
    fixture.componentRef.setInput('pokemon', BULBASAUR);
    const http = TestBed.inject(HttpTestingController);
    if (options.loggedIn) {
      const store = TestBed.inject(CaptureStore);
      store.loadCopies();
      TestBed.tick();
      http.expectOne(CAPTURES_URL).flush({ captures: [] });
      http.expectOne(COPIES_URL).flush({ copies: [COPY], boxSize: 30, boxes: 40 });
    }
    await loadCatalog();
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    return { fixture, element, cry, http };
  }

  it('shows everything about the copy, with the arrows of its nature, and plays its cry', async () => {
    const { element, cry } = await setup();

    expect(element.querySelector<HTMLInputElement>('[data-testid="nickname-input"]')!.value).toBe(
      'Bulbasaur',
    );
    const info = element.querySelector('[data-testid="data-info"]')!.textContent!;
    expect(info).toContain('Bulbasaur · No. 001');
    expect(info).toContain('Modest');
    expect(info).toContain('Overgrow');
    expect(info).toContain('♂ Male');
    expect(info).toContain('ash');
    expect(element.querySelector('[data-stat="specialAttack"] [aria-label]')?.textContent).toBe(
      '+',
    );
    expect(element.querySelector('[data-stat="attack"] [aria-label]')?.textContent?.trim()).toBe(
      '−',
    );
    expect(element.querySelector('[data-stat="speed"] [aria-label]')).toBeNull();
    expect(element.querySelector('[data-testid="data-total"]')?.textContent).toBe('908');
    expect(element.querySelector('[data-testid="data-moves"]')?.textContent).toContain('Vine Whip');
    expect(element.querySelector('[data-testid="data-types"]')?.textContent).toContain('Grass');
    expect(element.querySelector('[data-testid="data-experience"]')?.textContent).toContain(
      '4,551 to go',
    );
    expect(cry).toHaveBeenCalledTimes(1);
    expect(cryUrl(1)).toBe(
      'https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon/latest/1.ogg',
    );
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('names the admin as the original trainer of a Pokémon they gave', async () => {
    const { element, fixture } = await setup();
    fixture.componentRef.setInput('copy', { ...COPY, originalTrainer: null, fromAdmin: true });
    await fixture.whenStable();

    expect(
      element.querySelector('[data-testid="data-original-trainer"]')?.textContent?.trim(),
    ).toBe('Admin');
  });

  it('stays quiet when the sound is off', async () => {
    const { cry } = await setup({ muted: true });

    expect(cry).not.toHaveBeenCalled();
  });

  it('shows one section at a time on phones', async () => {
    const { fixture, element } = await setup({ phone: true });
    const shown = () =>
      ['info', 'stats', 'moves'].filter((section) =>
        element.querySelector('[data-testid="data-' + section + '"]'),
      );

    expect(shown()).toEqual(['info']);
    element.querySelector<HTMLButtonElement>('[data-tab="moves"]')!.click();
    await fixture.whenStable();
    expect(shown()).toEqual(['moves']);
    element.querySelector<HTMLButtonElement>('[data-tab="stats"]')!.click();
    await fixture.whenStable();
    expect(shown()).toEqual(['stats']);
    expect(element.querySelector('[data-stat="attack"] [aria-label]')?.textContent).toBe('▼');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('changes the nickname of a visitor, up to 20 letters, and says so', async () => {
    const { fixture, element } = await setup({ phone: true });

    element.querySelector<HTMLButtonElement>('[data-testid="nickname-edit"]')!.click();
    await fixture.whenStable();
    const input = element.querySelector<HTMLInputElement>('[data-testid="nickname-input"]')!;
    expect(input.maxLength).toBe(20);
    expect(input.value).toBe('Bulbasaur');
    input.value = '  Leafy  ';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await fixture.whenStable();

    expect(TestBed.inject(CaptureStore).copies()[0].nickname).toBe('Leafy');
    expect(
      TestBed.inject(ToastService)
        .toasts()
        .map(({ message }) => message),
    ).toEqual(['Nickname saved']);
  });

  it('sends the nickname of an account and leaves the editing with Escape', async () => {
    const { fixture, element, http } = await setup({ loggedIn: true, phone: true });
    const store = TestBed.inject(CaptureStore);

    element.querySelector<HTMLButtonElement>('[data-testid="nickname-edit"]')!.click();
    await fixture.whenStable();
    const input = element.querySelector<HTMLInputElement>('[data-testid="nickname-input"]')!;
    input.value = 'Leafy';
    input.dispatchEvent(new Event('input'));
    element.querySelector<HTMLButtonElement>('[data-testid="nickname-save"]')!.click();
    let request!: ReturnType<HttpTestingController['expectOne']>;
    await vi.waitFor(() => {
      request = http.expectOne(`${COPIES_URL}/7/nickname`);
    });
    expect(request.request.body).toEqual({ nickname: 'Leafy' });
    request.flush({ ...COPY, nickname: 'Leafy' });
    await vi.waitFor(() => expect(store.copies()[0].nickname).toBe('Leafy'));

    element.querySelector<HTMLButtonElement>('[data-testid="nickname-edit"]')!.click();
    await fixture.whenStable();
    element
      .querySelector('[data-testid="nickname-input"]')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(element.querySelector('[data-testid="nickname-input"]')).toBeNull();
    // The screen gives it the copy of the store, which this test does not do
    expect(element.querySelector('[data-testid="data-name"]')?.textContent?.trim()).toBe(
      'Bulbasaur',
    );
  });
});
