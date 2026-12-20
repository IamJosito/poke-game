import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { REWARDS_URL } from '../services/reputation.service';
import { lastReward, rewardList } from '../testing/reputation';
import { storeSession } from '../testing/session';
import { CaptureStore } from './capture.store';
import { InventoryStore } from './inventory.store';
import { ReputationRewardsStore } from './reputation-rewards.store';
import { WalletStore } from './wallet.store';

const WALLET = { pokedollars: 900, shinyTokens: 1 };

describe('ReputationRewardsStore', () => {
  afterEach(() => localStorage.clear());

  async function setup() {
    storeSession();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), ReputationRewardsStore],
    });
    const store = TestBed.inject(ReputationRewardsStore);
    const http = TestBed.inject(HttpTestingController);
    const loading = store.load();
    http.expectOne(REWARDS_URL).flush(rewardList());
    await loading;
    const reload = {
      inventory: vi.spyOn(TestBed.inject(InventoryStore), 'load').mockResolvedValue(),
      captures: vi.spyOn(TestBed.inject(CaptureStore), 'reload').mockImplementation(() => {}),
      wallet: vi.spyOn(TestBed.inject(WalletStore), 'receive'),
    };
    return { store, http, reload };
  }

  it('keeps the claimed reward and asks again for what it changed', async () => {
    const { store, http, reload } = await setup();
    const reward = lastReward({ state: 'claimed' });
    const claiming = store.claim(100);
    expect(store.claiming()).toBe(100);
    http.expectOne(`${REWARDS_URL}/100/claim`).flush({ reward, pending: 1, wallet: WALLET });

    expect(await claiming).toEqual({ status: 'claimed', reward });
    expect(store.list()).toMatchSnapshot();
    expect(reload.captures).toHaveBeenCalled();
    expect(reload.wallet).toHaveBeenCalledWith({ wallet: WALLET });
    expect(reload.inventory).not.toHaveBeenCalled();
  });

  it('says the list could not be loaded', async () => {
    const { store, http } = await setup();
    const loading = store.load();
    http.expectOne(REWARDS_URL).flush('boom', { status: 500, statusText: 'Error' });
    await loading;

    expect(store.loadFailed()).toBe(true);
  });
});
