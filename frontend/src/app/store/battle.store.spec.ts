import { ToastService } from '../shared/Toast/toast.service';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { BATTLES_URL } from '../services/battle.service';
import { battleOf, turnOf } from '../testing/battle';
import { BattleEvent, SideId, TurnResponse } from '../models/battle.model';
import { BattleError, BattleStore } from './battle.store';
import { AuthStore } from './auth.store';
import { CaptureStore } from './capture.store';
import { HeldItemStore } from './held-item.store';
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

  it('asks for a zone, and tells one that is closed from one there is not', async () => {
    const start = store.start('wild', 'costa');
    const asked = http.expectOne(BATTLES_URL);
    expect(asked.request.body).toEqual({ mode: 'wild', zone: 'costa' });
    asked.flush({ code: 'ZONE_CLOSED' }, { status: 409, statusText: 'Conflict' });
    expect(await start).toBeNull();
    expect(store.error()).toBe('zoneClosed');

    const other = store.start('story', 'jungla');
    http
      .expectOne(BATTLES_URL)
      .flush({ code: 'NO_ZONE' }, { status: 400, statusText: 'Bad Request' });
    await other;
    expect(store.error()).toBe('noZone');
  });

  it('gets the unfinished battle back, and gives it up', async () => {
    expect(await store.abandon()).toEqual([]);
    const resume = store.resume('arcade');
    http.expectOne(`${BATTLES_URL}/current?mode=arcade`).flush(battleOf({ mode: 'arcade' }));
    await resume;
    expect(store.battle()?.id).toBe(7);

    const failed = store.abandon();
    http.expectOne(`${BATTLES_URL}/7`).flush('', { status: 500, statusText: 'Server Error' });
    expect(await failed).toBeNull();
    expect(store.battle()).not.toBeNull();

    const toast = vi.spyOn(TestBed.inject(ToastService), 'success');
    const abandoned = store.abandon();
    http.expectOne(`${BATTLES_URL}/7`).flush({ berries: [], streakProtected: true });
    expect(await abandoned).toEqual([]);
    expect(store.battle()).toBeNull();
    expect(toast).toHaveBeenCalledWith('Protected streak: your streak stays as it was.');
  });

  it('asks again for the bag and the copies as soon as a berry is eaten or replaced', async () => {
    const reload = vi
      .spyOn(TestBed.inject(CaptureStore), 'reloadCopies')
      .mockImplementation(() => undefined);
    const item = (side: SideId, name: string): BattleEvent => ({
      type: 'item',
      side,
      pokemonId: 4,
      item: name,
      spent: true,
    });
    const asked: number[] = [];
    const turn = async (answer: TurnResponse) => {
      const sent = store.turn({ type: 'flee' });
      http.expectOne(`${BATTLES_URL}/7/turn`).flush(answer);
      await sent;
      asked.push(reload.mock.calls.length);
    };
    await started();

    // Neither the gems, which come back, nor what the rival eats
    await turn(turnOf([item('PLAYER', 'fire-gem'), item('RIVAL', 'oran-berry')]));
    await turn(turnOf([item('PLAYER', 'oran-berry')]));
    const berries = [{ index: 0, berry: 'oran-berry', left: 1, holds: true }];
    await turn({ ...turnOf([]), berries });
    const abandoned = store.abandon();
    http.expectOne(`${BATTLES_URL}/7`).flush({ berries });

    expect(await abandoned).toEqual(berries);
    expect([...asked, reload.mock.calls.length]).toEqual([0, 1, 2, 3]);
  });

  it('keeps the rare item pending to choose, and gives it or asks again when it has changed', async () => {
    const refresh = vi.spyOn(TestBed.inject(HeldItemStore), 'refresh').mockResolvedValue(undefined);
    const receive = vi
      .spyOn(TestBed.inject(WalletStore), 'receive')
      .mockImplementation(() => undefined);
    const RARE_URL = `${BATTLES_URL}/rare`;
    const progress = { wins: 10, of: 10 };
    // Visitors have none
    await store.loadRare();
    http.expectNone(RARE_URL);
    vi.spyOn(TestBed.inject(AuthStore), 'isLoggedIn').mockReturnValue(true);

    const load = store.loadRare();
    http.expectOne(RARE_URL).flush({ progress, choice: { options: ['leftovers', 'life-orb'] } });
    await load;
    expect(store.rare()?.choice?.options).toEqual(['leftovers', 'life-orb']);

    const changed = store.chooseRare('leftovers');
    expect(store.choosing()).toBe(true);
    http.expectOne(`${RARE_URL}/choice`).flush('no', { status: 400, statusText: 'Bad Request' });
    await new Promise((resolve) => setTimeout(resolve));
    http.expectOne(RARE_URL).flush({ progress, choice: { options: ['life-orb'] } });
    expect(await changed).toEqual({ status: 'changed' });
    expect(store.rare()?.choice?.options).toEqual(['life-orb']);

    const failed = store.chooseRare('life-orb');
    http.expectOne(`${RARE_URL}/choice`).flush('no', { status: 500, statusText: 'Server Error' });
    expect(await failed).toEqual({ status: 'failed' });

    const chosen = store.chooseRare('life-orb');
    const request = http.expectOne(`${RARE_URL}/choice`);
    expect(request.request.body).toEqual({ itemId: 'life-orb' });
    const wallet = { pokedollars: 5, shinyTokens: 0 };
    request.flush({ itemId: 'life-orb', money: null, rare: { progress }, wallet });
    expect(await chosen).toEqual({ status: 'chosen', itemId: 'life-orb', money: null });
    expect(store.rare()).toEqual({ progress });
    expect(store.choosing()).toBe(false);
    expect(receive).toHaveBeenCalledWith({ wallet });
    expect(refresh).toHaveBeenCalledTimes(1);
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
