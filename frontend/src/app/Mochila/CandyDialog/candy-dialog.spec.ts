import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CandyStep, UsedCandy } from '../../models/candy.model';
import { PokemonCopy } from '../../models/capture.model';
import { CANDIES_URL } from '../../services/candy.service';
import { CAPTURES_URL, COPIES_URL } from '../../services/capture.service';
import { LanguageService } from '../../services/language.service';
import { POKEMON_LIST_URL } from '../../services/pokemon.service';
import { SoundService } from '../../sound/sound.service';
import { candiesOf, flushCandies } from '../../testing/candy';
import { copyOf } from '../../testing/captures';
import { snapshotHtml } from '../../testing/html';
import { settle } from '../../testing/inventory';
import { pokemonListResponse } from '../../testing/pokemon';
import { ASH_SESSION, storeSession } from '../../testing/session';
import { candyBlock, evolutionsAt } from './candy-view';
import { CandyDialogComponent } from './candy-dialog';

const NAMES = [
  'bulbasaur',
  'ivysaur',
  'venusaur',
  'charmander',
  'charmeleon',
  'charizard',
  'squirtle',
];

const TEAM = [
  copyOf({ id: 1, pokemonId: 4, level: 14, teamSlot: 0, box: null, slot: null }),
  copyOf({ id: 2, pokemonId: 1, level: 100, teamSlot: 1, box: null, slot: null }),
  copyOf({ id: 3, pokemonId: 7, level: 12, teamSlot: 2, box: null, slot: null, reserved: true }),
];
const BOXED = [
  copyOf({ id: 4, pokemonId: 1, level: 7, slot: 0, working: true }),
  copyOf({ id: 5, pokemonId: 7, level: 9, slot: 1, working: true, atDaycare: true }),
  copyOf({ id: 6, pokemonId: 4, level: 20, slot: 2 }),
  copyOf({ id: 7, pokemonId: 7, level: 31, slot: 3, nickname: 'Rocky' }),
];

const STATS = {
  hp: 39,
  attack: 23,
  defense: 21,
  specialAttack: 26,
  specialDefense: 23,
  speed: 27,
};

const stepOf = (changes: Partial<CandyStep> = {}): CandyStep => ({
  fromLevel: 14,
  level: 16,
  from: 4,
  into: 5,
  shed: null,
  before: STATS,
  after: { ...STATS, hp: 49 },
  ...changes,
});

const usedOf = (steps: CandyStep[] = [stepOf()], quantity = 6): UsedCandy => ({
  copyId: 1,
  pokemonId: steps.at(-1)!.into ?? steps.at(-1)!.from,
  steps,
  quantity,
});

describe('CandyDialogComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  async function setup({ copies = [...TEAM, ...BOXED] as PokemonCopy[], quantity = 8 } = {}) {
    storeSession(ASH_SESSION);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    TestBed.inject(LanguageService).use('es');
    await TestBed.inject(LanguageService).ready();
    const play = vi.spyOn(TestBed.inject(SoundService), 'play').mockImplementation(() => {});
    const fixture = TestBed.createComponent(CandyDialogComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    const candies = candiesOf({
      quantity,
      battling: [6],
      evolutions: [
        { copyId: 1, level: 16, from: 4, pokemonId: 5 },
        { copyId: 1, level: 36, from: 5, pokemonId: 6 },
      ],
    });
    async function answer(): Promise<void> {
      await settle();
      TestBed.tick();
      http
        .match(POKEMON_LIST_URL)
        .forEach((request) => request.flush(pokemonListResponse(...NAMES)));
      http.match(CAPTURES_URL).forEach((request) => request.flush({ captures: [] }));
      http.match(COPIES_URL).forEach((request) => request.flush({ copies, boxSize: 30, boxes: 2 }));
      await flushCandies(http, candies);
      await fixture.whenStable();
    }
    await answer();
    const element = fixture.nativeElement as HTMLElement;
    const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
      element.querySelector<T>(selector)!;
    const text = (selector: string) => find(selector)?.textContent?.replace(/\s+/g, ' ').trim();
    const click = async (selector: string) => {
      find(selector).click();
      await fixture.whenStable();
    };
    const notes = () =>
      [...element.querySelectorAll('[data-note]')].map((note) => note.textContent!.trim());
    return { fixture, element, find, text, click, notes, http, answer, play };
  }

  it('offers the team, saying why some take none, and what the candies would do', async () => {
    const { element, find, text, notes, click } = await setup();

    expect(notes()).toEqual(['Nv. 14', 'Nv. 100 · Máximo', 'En un intercambio']);
    expect(find<HTMLButtonElement>('[data-copy="2"]').disabled).toBe(true);
    expect(text('[data-have]')).toBe('Tienes ×8');
    expect(text('[data-next-level]')).toBe('Nv. 15');
    expect(text('[data-message]')).toBe('');
    expect(text('[data-use]')).toBe('Usar 1 caramelo');

    await click('[data-more]');
    expect(text('[data-next-level]')).toBe('Nv. 16');
    expect(text('[data-message]')).toBe('Evolucionará a Charmeleon.');
    expect(text('[data-use]')).toBe('Usar 2 caramelos');
    expect(snapshotHtml(element)).toMatchSnapshot();

    await click('[data-max]');
    expect(text('[data-quantity]')).toBe('8');
    await click('[data-fewer]');
    expect(text('[data-quantity]')).toBe('7');
  });

  it('goes through the Boxes, with those busy or in a battle off', async () => {
    const { element, find, text, notes, click } = await setup();

    await click('[data-place="box"]');

    expect(text('[data-box]')).toBe('Caja 1');
    expect(notes()).toEqual(['En la Granja', 'En la Guardería', 'En un combate', 'Nv. 31']);
    expect(find('[data-copy="7"]').getAttribute('aria-pressed')).toBe('true');
    expect(snapshotHtml(element)).toMatchSnapshot();

    await click('[data-next-box]');
    expect(text('[data-box]')).toBe('Caja 2');
    expect(text('[role="status"]')).toBe('Esta caja está vacía.');
    expect(find<HTMLButtonElement>('[data-use]').disabled).toBe(true);
    await click('[data-previous-box]');
    expect(text('[data-box]')).toBe('Caja 1');
  });

  it('shows the evolution and the new stats, and goes back to use another', async () => {
    const { element, find, text, click, http, answer, play } = await setup();
    await click('[data-more]');

    await click('[data-use]');
    const request = http.expectOne(`${CANDIES_URL}/use`);
    expect(request.request.body).toEqual({ copyId: 1, quantity: 2 });
    request.flush(usedOf());
    await answer();

    expect(play).toHaveBeenCalledWith('levelup');
    expect(text('[data-headline]')).toBe('¡Charmander ha evolucionado a Charmeleon!');
    expect(text('[data-levels]')).toBe('Nv. 14 → Nv. 16');
    expect(snapshotHtml(element)).toMatchSnapshot();

    await click('[data-another]');
    expect(find('[data-use]')).not.toBeNull();
  });

  it('shows a level with no evolution, and what was left behind', async () => {
    const { element, text, find, click, http, answer } = await setup();

    await click('[data-use]');
    http
      .expectOne(`${CANDIES_URL}/use`)
      .flush(usedOf([stepOf({ level: 15, into: null, shed: 7 })], 0));
    await answer();

    expect(text('[data-headline]')).toBe('¡Charmander ha subido de nivel!');
    expect(text('[data-shed]')).toBe('Squirtle ha aparecido en tu Caja.');
    expect(snapshotHtml(element)).toMatchSnapshot();
    expect(find<HTMLButtonElement>('[data-another]').disabled).toBe(false);
  });

  it.each([
    ['COPY_WORKING', 'Ese Pokémon está ocupado.'],
    ['NOT_ENOUGH_CANDIES', 'No te quedan tantos caramelos.'],
    ['ANYTHING', 'No se ha podido usar. Inténtalo de nuevo.'],
  ])('says why it was refused: %s', async (code, message) => {
    const { text, click, http, answer } = await setup();

    await click('[data-use]');
    http.expectOne(`${CANDIES_URL}/use`).flush({ code }, { status: 409, statusText: 'x' });
    await new Promise((resolve) => setTimeout(resolve));
    await answer();

    expect(text('[data-message]')).toBe(message);
  });

  it('opens on the Boxes without a team, and closes with its buttons and Escape', async () => {
    const { fixture, find, click } = await setup({ copies: BOXED });
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);

    expect(find('[data-place="box"]').getAttribute('aria-pressed')).toBe('true');
    await click('[data-close-x]');
    await click('[data-cancel]');
    find('dialog').dispatchEvent(new Event('cancel', { cancelable: true }));

    expect(closed).toHaveBeenCalledTimes(3);
  });

  it('shows the evolutions one after the other, and the levels left at the end', async () => {
    const { text, find, click, http, answer, fixture } = await setup({ quantity: 40 });
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    await click('[data-max]');
    expect(text('[data-message]')).toBe('Evolucionará a Charizard.');

    await click('[data-use]');
    const steps = [
      stepOf(),
      stepOf({ fromLevel: 16, level: 36, from: 5, into: 6 }),
      stepOf({ fromLevel: 36, level: 54, from: 6, into: null }),
    ];
    http.expectOne(`${CANDIES_URL}/use`).flush(usedOf(steps, 0));
    await answer();

    const shown = () => [text('[data-headline]'), text('[data-levels]')];
    expect(shown()).toEqual(['¡Charmander ha evolucionado a Charmeleon!', 'Nv. 14 → Nv. 16']);
    expect(find<HTMLButtonElement>('[data-another]').disabled).toBe(true);
    await click('[data-done]');
    expect(shown()).toEqual(['¡Charmeleon ha evolucionado a Charizard!', 'Nv. 16 → Nv. 36']);
    await click('[data-done]');
    expect(shown()).toEqual(['¡Charizard ha subido de nivel!', 'Nv. 36 → Nv. 54']);
    expect(closed).not.toHaveBeenCalled();
    await click('[data-done]');
    expect(closed).toHaveBeenCalledOnce();
  });

  it('says nothing blocks a free one, and what it may end as', () => {
    expect(candyBlock(copyOf(), new Set())).toBeNull();
    const ahead = [
      { copyId: 1, level: 16, from: 4, pokemonId: 5 },
      { copyId: 1, level: 36, from: 5, pokemonId: 6 },
      { copyId: 2, level: 5, from: 1, pokemonId: 2 },
    ];
    expect(evolutionsAt(ahead, 1, 15)).toEqual([]);
    expect(evolutionsAt(ahead, 1, 30)).toEqual([5]);
    expect(evolutionsAt(ahead, 1, 40)).toEqual([6]);
  });
});
