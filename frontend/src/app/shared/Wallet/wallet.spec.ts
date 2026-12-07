import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { REDUCED_MOTION } from '../reduced-motion';
import { LanguageService } from '../../services/language.service';
import { WALLET_URL } from '../../services/wallet.service';
import { WalletStore } from '../../store/wallet.store';
import { snapshotHtml } from '../../testing/html';
import { storeSession } from '../../testing/session';
import { COUNT_MS } from './count-up';
import { MoneyEffectsService } from './money-effects.service';
import { WalletComponent } from './wallet';

describe('WalletComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  async function setup(reduced = false) {
    storeSession();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: REDUCED_MOTION, useValue: () => reduced },
      ],
    });
    const effects = TestBed.inject(MoneyEffectsService);
    const earn = vi.spyOn(effects, 'earn').mockReturnValue();
    const attach = vi.spyOn(effects, 'attach');
    const detach = vi.spyOn(effects, 'detach');
    const fixture = TestBed.createComponent(WalletComponent);
    const http = TestBed.inject(HttpTestingController);
    const element = fixture.nativeElement as HTMLElement;
    const store = TestBed.inject(WalletStore);
    const shown = () => ({
      pokedollars: element.querySelector('[data-pokedollars]')!.textContent!.trim(),
      shinyTokens: element.querySelector('[data-shiny-tokens]')!.textContent!.trim(),
    });
    return { fixture, http, element, store, earn, attach, detach, shown };
  }

  it('shows the balance of the account, counting up to it', async () => {
    const { fixture, http, element, attach, shown } = await setup();
    vi.useFakeTimers();
    TestBed.tick();
    expect(shown()).toEqual({ pokedollars: '0', shinyTokens: '0' });
    expect(attach).toHaveBeenCalledWith(element);

    http.expectOne(WALLET_URL).flush({ pokedollars: 12500, shinyTokens: 2 });
    await vi.advanceTimersByTimeAsync(COUNT_MS / 4);
    fixture.detectChanges();
    const halfway = Number(shown().pokedollars.replace(/\D/g, ''));
    expect(halfway).toBeGreaterThan(0);
    expect(halfway).toBeLessThan(12500);

    await vi.advanceTimersByTimeAsync(COUNT_MS);
    fixture.detectChanges();
    expect(shown()).toEqual({ pokedollars: '12,500', shinyTokens: '2' });
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('changes at once with reduced motion, in the format of the language', async () => {
    const { fixture, http, shown } = await setup(true);
    TestBed.inject(LanguageService).use('es');
    TestBed.tick();

    http.expectOne(WALLET_URL).flush({ pokedollars: 12500, shinyTokens: 0 });

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(shown()).toEqual({ pokedollars: '12.500', shinyTokens: '0' });
    });
  });

  it('makes coins fly when something pays and reads out what was earned', async () => {
    const { fixture, store, element, earn } = await setup(true);
    TestBed.tick();

    store.receive({
      earned: { pokedollars: 800, shinyTokens: 1, firstCaptureBonus: 500 },
      wallet: { pokedollars: 800, shinyTokens: 1 },
    });
    await fixture.whenStable();
    expect(earn).toHaveBeenCalledWith(800, 1);
    expect(element.querySelector('[data-announcement]')!.textContent).toBe(
      '+800 pokédollars +1 shiny tokens',
    );

    store.receive({
      earned: { pokedollars: 0, shinyTokens: 2, firstCaptureBonus: 0 },
      wallet: { pokedollars: 800, shinyTokens: 3 },
    });
    await fixture.whenStable();
    expect(element.querySelector('[data-announcement]')!.textContent).toBe('+2 shiny tokens');
  });

  it('lets go of the title bar when it leaves', async () => {
    const { fixture, element, detach } = await setup();
    TestBed.tick();

    fixture.destroy();

    expect(detach).toHaveBeenCalledWith(element);
  });
});
