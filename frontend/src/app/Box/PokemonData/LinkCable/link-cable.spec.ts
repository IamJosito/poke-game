import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PokemonCopy } from '../../../models/capture.model';
import { COPIES_URL } from '../../../services/capture.service';
import { SHINY_SHOP_URL } from '../../../services/shiny-shop.service';
import { ToastService } from '../../../shared/Toast/toast.service';
import { CaptureStore } from '../../../store/capture.store';
import { PokemonStore } from '../../../store/pokemon.store';
import { copyOf } from '../../../testing/captures';
import { snapshotHtml } from '../../../testing/html';
import { storeSession } from '../../../testing/session';
import { shinyShopOf } from '../../../testing/shiny-shop';
import { LinkCableComponent } from './link-cable';

const COPY: PokemonCopy = copyOf({ id: 7, pokemonId: 1 });
const BULBASAUR = {
  id: 1,
  name: 'bulbasaur',
  displayName: 'Bulbasaur',
  artworkUrl: '',
  spriteUrl: '',
};
const POKEMONS = [
  { id: 1, displayName: 'Bulbasaur' },
  { id: 2, displayName: 'Ivysaur' },
  { id: 3, displayName: 'Venusaur' },
];
const URL = `${COPIES_URL}/7/link-evolution`;

describe('LinkCableComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  async function setup({ owned = true, into = [2] }: { owned?: boolean; into?: number[] } = {}) {
    storeSession();
    const reload = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: CaptureStore, useValue: { reload } },
        { provide: PokemonStore, useValue: { pokemons: signal(POKEMONS) } },
      ],
    });
    const fixture = TestBed.createComponent(LinkCableComponent);
    fixture.componentRef.setInput('copy', COPY);
    fixture.componentRef.setInput('pokemon', BULBASAUR);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    const element = fixture.nativeElement as HTMLElement;
    http.expectOne(SHINY_SHOP_URL).flush(shinyShopOf({ owned: owned ? ['link-cable'] : [] }));
    await fixture.whenStable();
    // The store keeps the shop a moment after it arrives
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    if (owned) {
      http.expectOne(URL).flush({ into });
      await fixture.whenStable();
    }
    const click = async (selector: string) => {
      element.querySelector<HTMLButtonElement>(selector)!.click();
      await fixture.whenStable();
    };
    return { fixture, element, http, click, reload };
  }

  it('shows nothing without the upgrade, and does not ask', async () => {
    const { element, http } = await setup({ owned: false });

    http.expectNone(URL);
    expect(element.textContent!.trim()).toBe('');
  });

  it('shows nothing when it cannot evolve', async () => {
    const { element } = await setup({ into: [] });

    expect(element.textContent!.trim()).toBe('');
  });

  it('offers to evolve', async () => {
    const { element } = await setup();

    expect(element.querySelector('[data-testid="link-evolve"]')).not.toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('asks before evolving, and then tells what it became', async () => {
    const { element, http, click, reload } = await setup();
    await click('[data-testid="link-evolve"]');
    expect(element.textContent).toContain('Evolve Bulbasaur?');
    expect(snapshotHtml(element)).toMatchSnapshot();

    await click('[data-confirm]');
    http.expectOne({ method: 'POST', url: URL }).flush({
      copy: { ...COPY, pokemonId: 2 },
      evolvedFrom: 1,
    });
    TestBed.tick();

    expect(element.textContent).toContain('Your Bulbasaur evolved into Ivysaur.');
    expect(reload).toHaveBeenCalled();
    expect(snapshotHtml(element)).toMatchSnapshot();
    await click('[data-done]');
    expect(element.querySelector('dialog')).toBeNull();
  });

  it('names both when it may become either, and can be cancelled', async () => {
    const { element, http, click } = await setup({ into: [2, 3] });
    await click('[data-testid="link-evolve"]');

    expect(element.textContent).toContain('Ivysaur or Venusaur');
    expect(element.querySelectorAll('[data-target]')).toHaveLength(2);
    await click('[data-cancel]');
    expect(element.querySelector('dialog')).toBeNull();
    http.expectNone({ method: 'POST', url: URL });
  });

  it('says so when the server does not let it', async () => {
    const { element, http, click, reload } = await setup();
    const toast = vi.spyOn(TestBed.inject(ToastService), 'error');
    await click('[data-testid="link-evolve"]');
    await click('[data-confirm]');

    http
      .expectOne({ method: 'POST', url: URL })
      .flush({ code: 'BUSY' }, { status: 409, statusText: 'Conflict' });
    TestBed.tick();

    expect(toast).toHaveBeenCalledWith('It cannot evolve right now.');
    expect(reload).toHaveBeenCalled();
    expect(element.querySelector('dialog')).toBeNull();
  });
});
