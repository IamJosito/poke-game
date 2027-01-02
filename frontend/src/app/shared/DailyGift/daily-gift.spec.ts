import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { loadHeldItems } from '../../catalog/held-items';
import { DailyGiftStatus } from '../../models/daily-gift.model';
import { EMPTY_INVENTORY } from '../../models/inventory.model';
import { PatchNotesService } from '../../PatchNotes/patch-notes.service';
import { DAILY_GIFT_URL } from '../../services/daily-gift.service';
import { INVENTORY_URL } from '../../services/inventory.service';
import { LanguageService } from '../../services/language.service';
import { STARTER_URL } from '../../services/starter.service';
import { DailyGiftStore } from '../../store/daily-gift.store';
import { InventoryStore } from '../../store/inventory.store';
import { WalletStore } from '../../store/wallet.store';
import { snapshotHtml } from '../../testing/html';
import { storeSession } from '../../testing/session';
import { DailyGiftComponent } from './daily-gift';

const CLAIM_URL = `${DAILY_GIFT_URL}/claim`;
const TODAY: DailyGiftStatus = { available: true, day: '2027-01-15', secondsToNext: 3600 };
const WALLET = { pokedollars: 10_000, shinyTokens: 0 };

@Component({ template: '' })
class PageComponent {}

describe('DailyGiftComponent', () => {
  let fixture: ComponentFixture<DailyGiftComponent>;
  let http: HttpTestingController;

  /** Lets the answers reach the store; the app never settles, as other stores keep asking */
  async function settle(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
  }

  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  async function setup({ session = true, url = '/' } = {}): Promise<HTMLElement> {
    if (session) {
      storeSession();
    }
    TestBed.configureTestingModule({
      imports: [DailyGiftComponent],
      providers: [
        provideRouter([{ path: '**', component: PageComponent }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    TestBed.inject(LanguageService).use('es');
    await TestBed.inject(LanguageService).ready();
    await loadHeldItems();
    await TestBed.inject(Router).navigateByUrl(url);
    fixture = TestBed.createComponent(DailyGiftComponent);
    TestBed.tick();
    http = TestBed.inject(HttpTestingController);
    return fixture.nativeElement as HTMLElement;
  }

  /** The server answers about today's gift, and about the starter when it is asked */
  async function answer(status: DailyGiftStatus = TODAY, chosen = true): Promise<void> {
    http.expectOne(DAILY_GIFT_URL).flush(status);
    await settle();
    http.match(STARTER_URL).forEach((request) => request.flush({ chosen, options: [] }));
    await settle();
  }

  function press(element: HTMLElement, selector: string): void {
    element.querySelector<HTMLButtonElement>(selector)!.click();
    TestBed.tick();
  }

  async function open(element: HTMLElement, body: object, status = 200): Promise<void> {
    press(element, '[data-open]');
    http.expectOne(CLAIM_URL).flush(body, { status, statusText: 'x' });
    await settle();
  }

  it('brings the gift closed and, once pressed, shows what came out', async () => {
    const element = await setup();
    await answer();
    expect(snapshotHtml(element)).toMatchSnapshot();
    const receive = vi.spyOn(TestBed.inject(WalletStore), 'receive');

    await open(element, { itemId: 'leftovers', rarity: 'rare', money: null, wallet: WALLET });

    expect(element.querySelector('[data-rarity]')!.textContent!.trim()).toBe('Raro');
    expect(element.textContent).toContain('Guardado en tu Mochila.');
    expect(receive).toHaveBeenCalledWith({
      wallet: WALLET,
      earned: { pokedollars: 0, shinyTokens: 0, firstCaptureBonus: 0 },
    });
    expect(snapshotHtml(element)).toMatchSnapshot();

    press(element, '[data-accept]');
    expect(element.querySelector('dialog')).toBeNull();
  });

  it('shows a Rare Candy as special, saved in the Bag', async () => {
    const element = await setup();
    await answer();
    await open(element, { itemId: 'rare-candy', rarity: 'special', money: null, wallet: WALLET });
    http.match(INVENTORY_URL).forEach((request) => request.flush(EMPTY_INVENTORY));
    await settle();

    expect(element.querySelector('[data-rarity]')!.textContent!.trim()).toBe('Especial');
    expect(element.querySelector('[data-rarity]')!.classList).toContain('pg-vi');
    expect(element.querySelector('h2.mt-1\\.5')!.textContent!.trim()).toBe('Caramelo Raro');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('says what a repeated item paid', async () => {
    const element = await setup();
    await answer();

    await open(element, { itemId: 'leftovers', rarity: 'rare', money: 10_000, wallet: WALLET });

    expect(element.textContent).toContain('Ya lo tenías: recibes ₽10.000.');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('stays closed when opening fails, to try again', async () => {
    const element = await setup();
    await answer();

    await open(element, {}, 500);

    expect(element.querySelector('[role="alert"]')).not.toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();

    await open(element, { itemId: 'sitrus-berry', rarity: 'common', money: null, wallet: WALLET });
    expect(element.querySelector('[role="alert"]')).toBeNull();
    expect(element.querySelector('[data-rarity]')).not.toBeNull();
  });

  it('says so when it had been opened elsewhere', async () => {
    const element = await setup();
    await answer();

    await open(element, { code: 'GIFT_CLAIMED' }, 409);

    expect(element.textContent).toContain('Ya has abierto el de hoy');
    press(element, '[data-accept]');
    expect(element.querySelector('dialog')).toBeNull();
  });

  it('asks nothing and shows nothing without an account', async () => {
    const element = await setup({ session: false });

    http.expectNone(DAILY_GIFT_URL);
    expect(element.querySelector('dialog')).toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('shows nothing once today’s gift is opened', async () => {
    const element = await setup();

    await answer({ ...TODAY, available: false });

    expect(element.querySelector('dialog')).toBeNull();
  });

  it('waits for the starter, a free screen and no other notice', async () => {
    const element = await setup({ url: '/battle?mode=wild' });
    await answer();
    const router = TestBed.inject(Router);
    const shown = () => element.querySelector('dialog') !== null;
    const go = async (url: string) => {
      await router.navigateByUrl(url);
      TestBed.tick();
    };
    expect(shown()).toBe(false);

    for (const url of ['/arcade', '/minigames', '/idle/mine', '/starter']) {
      await go(url);
      expect(shown()).toBe(false);
    }
    await go('/shop');
    expect(shown()).toBe(true);

    fixture.componentRef.setInput('busy', true);
    TestBed.tick();
    expect(shown()).toBe(false);
    fixture.componentRef.setInput('busy', false);
    TestBed.inject(PatchNotesService).open.set(true);
    TestBed.tick();
    expect(shown()).toBe(false);
  });

  it('waits for the starter pack to be told about', async () => {
    const element = await setup();
    const inventory = TestBed.inject(InventoryStore);
    await answer();
    expect(element.querySelector('dialog')).not.toBeNull();

    inventory.show();
    TestBed.tick();
    http.expectOne(INVENTORY_URL).flush({ ...EMPTY_INVENTORY, starterPack: 10 });
    await settle();
    expect(element.querySelector('dialog')).toBeNull();

    inventory.dismissStarterPack();
    TestBed.tick();
    expect(element.querySelector('dialog')).not.toBeNull();
  });

  it('is not over the choice of the starter', async () => {
    const element = await setup({ url: '/settings' });

    await answer(TODAY, false);

    expect(element.querySelector('dialog')).toBeNull();
  });

  it('comes back after being closed only when the app is entered again or the day changes', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(0);
    const element = await setup();
    await answer();
    const router = TestBed.inject(Router);

    press(element, '[data-close-x]');
    expect(element.querySelector('dialog')).toBeNull();
    // The same day, nothing is asked again
    await router.navigateByUrl('/shop');
    http.expectNone(DAILY_GIFT_URL);

    now.mockReturnValue(3_600_000);
    document.dispatchEvent(new Event('visibilitychange'));
    await answer({ available: true, day: '2027-01-16', secondsToNext: 86_400 });

    expect(element.querySelector('dialog')).not.toBeNull();
    expect(TestBed.inject(DailyGiftStore).dismissed()).toBe('2027-01-15');
  });

  it('asks again with the next page when the server did not answer', async () => {
    await setup();
    http.expectOne(DAILY_GIFT_URL).error(new ProgressEvent('error'));
    await settle();

    await TestBed.inject(Router).navigateByUrl('/shop');

    http.expectOne(DAILY_GIFT_URL);
  });
});
