import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NO_MOTION } from '../reduced-motion';
import { LanguageService } from '../../services/language.service';
import { WALLET_URL } from '../../services/wallet.service';
import { WalletStore } from '../../store/wallet.store';
import { snapshotHtml } from '../../testing/html';
import { storeSession } from '../../testing/session';
import { COUNT_MS } from './count-up';
import { MoneyEffectsService } from './money-effects.service';
import { RECEIPT_MS, WalletComponent } from './wallet';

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
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: NO_MOTION, useValue: () => reduced },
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

  it('names each currency in a tooltip of the app, not of the browser', async () => {
    const { fixture, element } = await setup();
    TestBed.tick();
    const pokedollars = element.querySelector('[data-pokedollars]')!.parentElement!;
    const tooltip = () => document.body.querySelector<HTMLElement>('app-tooltip');
    expect(element.querySelector('[title]')).toBeNull();

    pokedollars.dispatchEvent(new MouseEvent('mouseenter'));
    await fixture.whenStable();
    expect(tooltip()!.textContent!.trim()).toBe('Pokédollars');
    expect(pokedollars.getAttribute('aria-describedby')).toBe(tooltip()!.id);

    pokedollars.dispatchEvent(new MouseEvent('mouseleave'));
    await fixture.whenStable();
    expect(tooltip()).toBeNull();

    element
      .querySelector('[data-shiny-tokens]')!
      .parentElement!.dispatchEvent(new MouseEvent('mouseenter'));
    await fixture.whenStable();
    expect(tooltip()!.textContent!.trim()).toBe('Shiny tokens');
    fixture.destroy();
    expect(tooltip()).toBeNull();
  });

  it('opens how money is earned, and gives the focus back when it closes', async () => {
    const { fixture, element } = await setup();
    TestBed.tick();
    const wallet = element.querySelector<HTMLButtonElement>('[data-testid="wallet"]')!;
    expect(wallet.getAttribute('aria-expanded')).toBe('false');

    wallet.click();
    await fixture.whenStable();
    expect(wallet.getAttribute('aria-expanded')).toBe('true');
    expect(element.querySelector('[data-earnings]')).not.toBeNull();

    element.querySelector<HTMLButtonElement>('[data-earnings] [data-close]')!.click();
    await fixture.whenStable();
    expect(element.querySelector('[data-earnings]')).toBeNull();
    expect(document.activeElement).toBe(wallet);
  });

  it('breaks down what a capture paid under the wallet, for a while', async () => {
    const { fixture, store, element } = await setup(true);
    TestBed.tick();
    vi.useFakeTimers();
    const receipt = () => element.querySelector<HTMLElement>('[data-receipt]');
    const words = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim();
    /** What a line says, and how much */
    const line = (name: string) => {
      const found = receipt()!.querySelector(`[data-receipt-line="${name}"]`);
      return found ? [...found.children].map(words) : null;
    };

    store.receive({
      earned: {
        pokedollars: 3875,
        shinyTokens: 1,
        firstCaptureBonus: 500,
        berryBonus: 900,
        effectBonus: 675,
        rarity: 'rare',
      },
      wallet: { pokedollars: 3875, shinyTokens: 1 },
    });
    fixture.detectChanges();
    // As on a receipt: the capture, each bonus on top of it, then the total
    expect(line('capture')).toEqual(['Capture Rare', '₽1,800']);
    expect(line('berry')).toEqual(['Meloc Berry (+50%)', '+₽900']);
    expect(line('effect')).toEqual(['Throw effect', '+₽675']);
    expect(line('first')).toEqual(['First capture', '+₽500']);
    expect(line('shiny')).toEqual(['Shiny Pokémon', '+1 ✦Shiny tokens']);
    expect(words(receipt()!.querySelector('[data-receipt-total]')!)).toBe('Total₽3,875 · +1 ✦');
    expect(snapshotHtml(receipt()!)).toMatchSnapshot();

    // The pointer over it keeps it
    const host = element.querySelector('app-earnings-receipt')!;
    host.dispatchEvent(new MouseEvent('mouseenter'));
    await vi.advanceTimersByTimeAsync(RECEIPT_MS * 2);
    expect(receipt()).not.toBeNull();
    host.dispatchEvent(new MouseEvent('mouseleave'));
    await vi.advanceTimersByTimeAsync(RECEIPT_MS);
    fixture.detectChanges();
    expect(receipt()).toBeNull();
  });

  it('shows only what a capture paid, and closes with its button', async () => {
    const { fixture, store, element } = await setup(true);
    TestBed.tick();
    const receipt = () => element.querySelector<HTMLElement>('[data-receipt]');

    // Bringing a guest wallet pays one amount: nothing to break down
    store.receive({
      earned: { pokedollars: 250, shinyTokens: 0, firstCaptureBonus: 0 },
      wallet: { pokedollars: 250, shinyTokens: 0 },
    });
    await fixture.whenStable();
    expect(receipt()).toBeNull();

    store.receive({
      earned: { pokedollars: 300, shinyTokens: 0, firstCaptureBonus: 0, rarity: 'common' },
      wallet: { pokedollars: 550, shinyTokens: 0 },
    });
    await fixture.whenStable();
    expect(receipt()!.querySelector('[data-receipt-line="first"]')).toBeNull();
    expect(receipt()!.querySelector('[data-receipt-line="berry"]')).toBeNull();
    expect(receipt()!.querySelector('[data-receipt-line="shiny"]')).toBeNull();
    expect(receipt()!.querySelector('[data-receipt-total]')!.textContent).toContain('₽300');

    element.querySelector<HTMLButtonElement>('[data-close-receipt]')!.click();
    await fixture.whenStable();
    expect(receipt()).toBeNull();
  });

  it('breaks down an arcade capture as soon as the minigame is won', async () => {
    const { fixture, store, element } = await setup(true);
    TestBed.tick();

    store.receive({
      earned: { pokedollars: 50, shinyTokens: 0, firstCaptureBonus: 0, arcade: true },
      wallet: { pokedollars: 50, shinyTokens: 0 },
    });
    await fixture.whenStable();

    const receipt = element.querySelector<HTMLElement>('[data-receipt]')!;
    const words = (node: Element) => node.textContent!.replace(/s+/g, ' ').trim();
    expect(words(receipt.querySelector('[data-receipt-line="capture"]')!)).toBe(
      'Arcade minigame ₽50',
    );
    expect(receipt.querySelector('[data-receipt-line="first"]')).toBeNull();
    expect(words(receipt.querySelector('[data-receipt-total]')!)).toBe('Total₽50');
  });

  it('counts coin by coin while a celebration holds it, with no coins nor breakdown', async () => {
    const { fixture, http, store, earn, shown } = await setup(true);
    TestBed.tick();
    http.expectOne(WALLET_URL).flush({ pokedollars: 1000, shinyTokens: 0 });
    await vi.waitFor(() => expect(store.wallet().pokedollars).toBe(1000));
    fixture.detectChanges();
    const money = TestBed.inject(MoneyEffectsService);
    const hold = money.hold();
    store.receive({
      earned: { pokedollars: 500, shinyTokens: 0, firstCaptureBonus: 0, arcade: true },
      wallet: { pokedollars: 1500, shinyTokens: 0 },
    });
    TestBed.tick();
    fixture.detectChanges();
    expect(shown().pokedollars).toBe('1,000');
    expect(earn).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('app-earnings-receipt')).toBeNull();

    hold.step(0, 5);
    TestBed.tick();
    fixture.detectChanges();
    expect(shown().pokedollars).toBe('1,100');

    hold.release();
    TestBed.tick();
    fixture.detectChanges();
    expect(shown().pokedollars).toBe('1,500');

    // A hold taken over by a newer one does nothing
    const newer = money.hold();
    hold.release();
    expect(money.held()).toBe(0);
    newer.release();
    expect(money.held()).toBeNull();
  });

  it('lets go of the title bar when it leaves', async () => {
    const { fixture, element, detach } = await setup();
    TestBed.tick();

    fixture.destroy();

    expect(detach).toHaveBeenCalledWith(element);
  });
});
