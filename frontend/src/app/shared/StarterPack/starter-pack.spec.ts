import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CAPTURES_URL } from '../../services/capture.service';
import { FIRST_GENERATION_URL } from '../../services/pokemon.service';
import { CaptureStore } from '../../store/capture.store';
import { WalletStore } from '../../store/wallet.store';
import { snapshotHtml } from '../../testing/html';
import { flushGuestInventory, flushInventory } from '../../testing/inventory';
import { pokemonListResponse } from '../../testing/pokemon';
import { OAK_ADMIN_SESSION, storeSession } from '../../testing/session';
import { StarterPackComponent } from './starter-pack';

describe('StarterPackComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup(starterPack: number) {
    storeSession(null);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(StarterPackComponent);
    TestBed.tick();
    await flushGuestInventory(TestBed.inject(HttpTestingController), { starterPack });
    await fixture.whenStable();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  it('tells a new trainer about the balls they were given, once', async () => {
    const { fixture, element } = await setup(10);

    expect(element.querySelector('[data-starter-pack]')!.textContent).toContain(
      'This is what you get to start with:',
    );
    expect(element.querySelector('[data-starter="item:poke-ball"]')!.textContent).toContain('×10');
    expect(snapshotHtml(element)).toMatchSnapshot();

    element.querySelector<HTMLButtonElement>('[data-starter-ok]')!.click();
    await fixture.whenStable();
    expect(element.querySelector('[data-starter-pack]')).toBeNull();
  });

  it('closes with Escape', async () => {
    const { fixture, element } = await setup(10);

    element.querySelector('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }));
    await fixture.whenStable();

    expect(element.querySelector('[data-starter-pack]')).toBeNull();
  });

  it('says nothing to a trainer who already had it', async () => {
    const { element } = await setup(0);

    expect(element.querySelector('[data-starter-pack]')).toBeNull();
  });
  it('lists everything given, and asks again for the money and the Pokémon of an account', async () => {
    storeSession(OAK_ADMIN_SESSION);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const captures = vi.spyOn(TestBed.inject(CaptureStore), 'reload');
    const wallet = vi.spyOn(TestBed.inject(WalletStore), 'load').mockResolvedValue();
    const fixture = TestBed.createComponent(StarterPackComponent);
    TestBed.tick();
    await flushInventory(TestBed.inject(HttpTestingController), {
      starterBatch: [
        { currency: 'pokedollars', quantity: 500 },
        { pokemonId: 1, shiny: true, quantity: 1 },
      ],
    });
    TestBed.tick();
    TestBed.inject(HttpTestingController)
      .expectOne(FIRST_GENERATION_URL)
      .flush(pokemonListResponse('bulbasaur'));
    TestBed.inject(HttpTestingController)
      .match(CAPTURES_URL)
      .forEach((request) => request.flush({ captures: [] }));
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelectorAll('[data-starter]')).toHaveLength(2);
    expect(element.querySelector('[data-shiny]')).not.toBeNull();
    expect(wallet).toHaveBeenCalled();
    expect(captures).toHaveBeenCalled();
  });
});
