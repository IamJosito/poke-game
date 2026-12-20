import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { BATTLES_URL } from '../services/battle.service';
import { battleOf, turnOf } from '../testing/battle';
import { BattleError, BattleStore } from './battle.store';
import { WalletStore } from './wallet.store';

describe('BattleStore', () => {
  let store: InstanceType<typeof BattleStore>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    store = TestBed.inject(BattleStore);
    http = TestBed.inject(HttpTestingController);
  });

  async function started(): Promise<void> {
    const start = store.start('story');
    http.expectOne(BATTLES_URL).flush(battleOf());
    await start;
  }

  async function failedTurn(status: number, code?: string): Promise<BattleError | null> {
    const turn = store.turn({ type: 'flee' });
    http.expectOne(`${BATTLES_URL}/7/turn`).flush({ code }, { status, statusText: 'Error' });
    await turn;
    return store.error();
  }

  it('keeps the battle the server answers, one turn at a time', async () => {
    await started();
    const turn = store.turn({ type: 'move', move: 'scratch' });

    expect(await store.turn({ type: 'flee' })).toBeNull();

    http.expectOne(`${BATTLES_URL}/7/turn`).flush(turnOf([], battleOf({ version: 2 })));
    await turn;
    expect(store.battle()?.version).toBe(2);
    expect(store.pending()).toBe(false);
  });

  it('tells the story streak and the arcade series apart', async () => {
    expect(store.streak()).toBeNull();
    expect(store.runWins()).toBe(0);
    await started();
    expect(store.streak()).toBe(2);
    expect(store.runWins()).toBe(0);

    const start = store.start('arcade');
    http.expectOne(BATTLES_URL).flush(battleOf({ mode: 'arcade', streak: 0, runWins: 4 }));
    await start;
    expect(store.streak()).toBeNull();
    expect(store.runWins()).toBe(4);
  });

  it('tells apart no team, a battle that is gone and a failure to retry', async () => {
    const start = store.start('story');
    http.expectOne(BATTLES_URL).flush({ code: 'NO_TEAM' }, { status: 409, statusText: 'Conflict' });
    await start;
    const errors = [store.error()];
    await started();
    errors.push(await failedTurn(404), await failedTurn(409, 'BATTLE_ENDED'));
    errors.push(await failedTurn(500));
    store.clearError();
    errors.push(store.error());

    expect(errors).toMatchSnapshot();
  });

  it('gets the unfinished battle back, and gives it up', async () => {
    expect(await store.abandon()).toBe(true);
    const resume = store.resume('arcade');
    http.expectOne(`${BATTLES_URL}/current?mode=arcade`).flush(battleOf({ mode: 'arcade' }));
    await resume;
    expect(store.battle()?.id).toBe(7);

    const failed = store.abandon();
    http.expectOne(`${BATTLES_URL}/7`).flush('', { status: 500, statusText: 'Server Error' });
    expect(await failed).toBe(false);
    expect(store.battle()).not.toBeNull();

    const abandoned = store.abandon();
    http.expectOne(`${BATTLES_URL}/7`).flush(null, { status: 204, statusText: 'No Content' });
    expect(await abandoned).toBe(true);
    expect(store.battle()).toBeNull();
  });

  it('asks nothing for a turn without a battle', async () => {
    expect(await store.turn({ type: 'flee' })).toBeNull();
    http.expectNone(`${BATTLES_URL}/7/turn`);
  });

  it('moves the wallet only once the battle is settled', () => {
    const wallet = TestBed.inject(WalletStore);
    const receive = vi.spyOn(wallet, 'receive').mockImplementation(() => undefined);

    store.settle(turnOf([]));

    expect(receive.mock.calls).toMatchSnapshot();
  });
});
