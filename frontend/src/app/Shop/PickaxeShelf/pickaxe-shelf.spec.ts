import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MINE_URL } from '../../services/mine.service';
import { WALLET_URL } from '../../services/wallet.service';
import { ToastService } from '../../shared/Toast/toast.service';
import { snapshotHtml } from '../../testing/html';
import { settle } from '../../testing/inventory';
import { flushMine, mineOf } from '../../testing/mine';
import { SoundService } from '../../sound/sound.service';
import { ASH_SESSION, storeSession } from '../../testing/session';
import { flushWorkshop } from '../../testing/workshop';
import { PickaxeShelfComponent } from './pickaxe-shelf';

describe('PickaxeShelfComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup({ loggedIn = true, money = 9000, iron = 25 } = {}) {
    storeSession(loggedIn ? ASH_SESSION : null);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(PickaxeShelfComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    if (loggedIn) {
      await settle();
      http.match(WALLET_URL).forEach((r) => r.flush({ pokedollars: money, shinyTokens: 0 }));
      await flushWorkshop(http, { materials: [{ itemId: 'iron', quantity: iron }] });
      await flushMine(http);
    }
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
      element.querySelector<T>(selector);
    const render = async () => {
      await settle();
      await settle();
      await fixture.whenStable();
    };
    const click = async (selector: string) => {
      find(selector)!.click();
      await render();
    };
    const answer = async (
      url: string,
      body: unknown,
      options?: { status: number; statusText: string },
    ) => {
      await settle();
      http.expectOne(url).flush(body as object, options);
      await render();
    };
    const toasts = () =>
      TestBed.inject(ToastService)
        .toasts()
        .map(({ message }) => message);
    return { element, find, click, answer, toasts };
  }

  it('asks visitors to log in', async () => {
    const { element } = await setup({ loggedIn: false });

    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('only sells the next pickaxe, after confirming', async () => {
    const { element, find, click, answer, toasts } = await setup();

    expect(snapshotHtml(element)).toMatchSnapshot();
    const play = vi.spyOn(TestBed.inject(SoundService), 'play');
    await click('[data-item="iron"] [data-buy-pickaxe]');
    await click('app-confirm-dialog [data-confirm]');
    await answer(`${MINE_URL}/pickaxes/iron/buy?expectedPrice=2000`, mineOf({ equipped: 'iron' }));

    expect(toasts()).toEqual(['Bought! Iron pickaxe equipped.']);
    expect(play).toHaveBeenCalledWith('purchase');
    expect(find('app-confirm-dialog')).toBeNull();
  });

  it.each([[{ money: 10 }], [{ iron: 3 }]])('cannot buy without enough %o', async (short) => {
    const { find } = await setup(short);

    expect(find<HTMLButtonElement>('[data-item="iron"] [data-buy-pickaxe]')!.disabled).toBe(true);
  });

  it('shows the new price when it changed, to be confirmed again', async () => {
    const { find, click, answer, toasts } = await setup();

    await click('[data-item="iron"] [data-buy-pickaxe]');
    await click('app-confirm-dialog [data-confirm]');
    await answer(
      `${MINE_URL}/pickaxes/iron/buy?expectedPrice=2000`,
      { code: 'PRICE_CHANGED' },
      { status: 409, statusText: 'Conflict' },
    );
    const mine = mineOf();
    mine.pickaxes[2] = { ...mine.pickaxes[2], price: 2500 };
    await answer(MINE_URL, mine);

    expect(toasts()).toEqual([
      'The price has changed and nothing was charged. Check it and buy again.',
    ]);
    expect(find('[data-item="iron"] [data-price]')!.textContent!.trim()).toBe('₽2,500');
    expect(find('[data-item="iron"] [data-buy-pickaxe]')).not.toBeNull();
  });

  it('says when buying or swapping fails', async () => {
    const { click, answer, toasts } = await setup();

    await click('[data-item="iron"] [data-buy-pickaxe]');
    await click('app-confirm-dialog [data-confirm]');
    await answer(
      `${MINE_URL}/pickaxes/iron/buy?expectedPrice=2000`,
      { code: 'MISSING_MATERIALS' },
      { status: 409, statusText: 'Conflict' },
    );
    await answer(MINE_URL, mineOf());
    await click('[data-item="wood"] [data-use]');
    await answer(`${MINE_URL}/pickaxe`, {}, { status: 500, statusText: 'Error' });
    await answer(MINE_URL, mineOf());

    expect(toasts()).toEqual(['You are missing materials.', 'Could not change the pickaxe.']);
  });
});
