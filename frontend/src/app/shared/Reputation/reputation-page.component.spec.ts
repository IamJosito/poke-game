import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { loadHeldItems } from '../../catalog/held-items';
import { LevelReward, RareChoice, Reputation, RewardList } from '../../models/reputation.model';
import { REWARDS_URL } from '../../services/reputation.service';
import { CaptureStore } from '../../store/capture.store';
import { HeldItemStore } from '../../store/held-item.store';
import { ReputationStore } from '../../store/reputation.store';
import { snapshotHtml } from '../../testing/html';
import { lastReward, levelReward, rareReward, rewardList } from '../../testing/reputation';
import { storeSession } from '../../testing/session';
import { SpeciesNames } from '../Friends/Trades/trade-names';
import { ToastService } from '../Toast/toast.service';
import { ReputationPageComponent } from './reputation-page.component';

describe('ReputationPageComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup({
    reputation = { level: 8, points: 160, next: 2150 } as Reputation,
    list = rewardList() as RewardList | null,
  } = {}) {
    await loadHeldItems();
    storeSession();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        // The real one asks for the captures, which these tests have nothing to say about
        { provide: CaptureStore, useValue: { reload: vi.fn() } },
        // Nothing here names a Pokémon, so their list is not asked for
        { provide: SpeciesNames, useValue: { of: () => '' } },
        { provide: HeldItemStore, useValue: { refresh: vi.fn() } },
        {
          provide: ReputationStore,
          useValue: {
            reputation: () => reputation,
            show: vi.fn(),
            setPending: vi.fn(),
            pending: () => 0,
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(ReputationPageComponent);
    const http = TestBed.inject(HttpTestingController);
    const element = fixture.nativeElement as HTMLElement;
    const settle = async () => {
      await new Promise((resolve) => setTimeout(resolve));
      fixture.detectChanges();
      await fixture.whenStable();
    };
    fixture.detectChanges();
    if (list) {
      http.expectOne(REWARDS_URL).flush(list);
      await settle();
    }
    const find = (selector: string) => element.querySelector<HTMLElement>(selector);
    const text = (selector: string) => find(selector)!.textContent!.replace(/\s+/g, ' ').trim();
    const click = async (selector: string) => {
      find(selector)!.click();
      await settle();
    };
    const answer = async (level: number, pending: number) => {
      const reward = list!.rewards.find((other) => other.level === level)!;
      http.expectOne(`${REWARDS_URL}/${level}/claim`).flush({
        reward: { ...reward, state: 'claimed' },
        pending,
        wallet: { pokedollars: 2500, shinyTokens: 0 },
      });
      await settle();
    };
    const refuse = async (level: number, status: number) => {
      http
        .expectOne(`${REWARDS_URL}/${level}/claim`)
        .flush('no', { status, statusText: 'Refused' });
      await settle();
    };
    const toasts = () => TestBed.inject(ToastService).toasts();
    /** Answers the choice of a rare item, with the levels as they are after it */
    const chosen = async (level: number, given: object, rewards: LevelReward[]) => {
      const request = http.expectOne(`${REWARDS_URL}/${level}/choice`);
      const reward = rewards.find((other) => other.level === level);
      const wallet = { pokedollars: 0, shinyTokens: 0 };
      request.flush({ reward, pending: 0, wallet, ...given });
      await settle();
      http.expectOne(REWARDS_URL).flush(rewardList({ rewards }));
      await settle();
      return request.request.body;
    };
    return { element, http, find, text, click, answer, refuse, settle, toasts, chosen };
  }

  it('is a page with the level, the reward of each one and the last one apart', async () => {
    const { element, find, text } = await setup();

    expect(element.querySelector('.pg-ph h1')?.textContent).toBe('Reputation');
    expect(element.querySelector('.pg-ph a')?.getAttribute('href')).toBe('/');
    expect(text('[data-bar]')).toBe('160 / 2,150');
    expect(text('[data-pending]')).toBe('2 to claim');
    expect(text('[data-claim-all]')).toBe('Claim all (2)');
    expect(find('[data-level="6"]')!.textContent).toContain('Claimed');
    expect(find('[data-level="7"] [data-claim]')).not.toBeNull();
    expect(find('[data-level="9"] [data-claim]')).toBeNull();
    expect(find('[data-level="100"]')).toBeNull();
    expect(text('[data-last]')).toContain('Level 100');
    expect(snapshotHtml(element.querySelector('app-screen')!)).toMatchSnapshot();
  });

  it('claims one reward and offers the next one, until none is left', async () => {
    const { find, text, click, answer } = await setup();

    await click('[data-level="7"] [data-claim]');
    expect(find('[data-level="8"] [data-claim]')!.hasAttribute('disabled')).toBe(true);
    await answer(7, 1);
    expect(text('[data-saved]')).toBe('Saved in your wallet. You have 1 reward left to claim.');

    await click('[data-next]');
    await answer(8, 0);
    expect(text('[data-saved]')).toBe('Saved in your Bag. You have no rewards left to claim.');
    expect(find('[data-next]')).toBeNull();
    await click('[data-reward-card] [data-ok]');
    expect(find('[data-reward-card]')).toBeNull();
    expect(find('[data-claim-all]')!.classList).toContain('invisible');
  });

  it('claims them all from the lowest level, without a card for each', async () => {
    const { find, click, answer, http } = await setup();

    await click('[data-claim-all]');
    await answer(7, 1);
    await answer(8, 0);

    expect(find('[data-reward-card]')).toBeNull();
    expect(find('[data-claim]')).toBeNull();
    http.expectNone(({ url }) => url.startsWith(REWARDS_URL));
  });

  it('stops claiming them all at the first failure', async () => {
    const { click, refuse, text, http } = await setup();

    await click('[data-claim-all]');
    await refuse(7, 500);

    expect(text('[role="alert"]')).toContain('could not be claimed');
    http.expectNone(`${REWARDS_URL}/8/claim`);
  });

  const DONE: Partial<RareChoice> = { state: 'claimed', options: [] };

  it('gives the reward of a level and then its rare item to choose', async () => {
    const level30 = { ...rareReward(30), state: 'claimable' } as LevelReward;
    const { find, text, click, answer, chosen, toasts } = await setup({
      list: rewardList({
        level: 52,
        rewards: [level30, rareReward(50), rareReward(70, { state: 'locked', options: [] })],
      }),
    });
    expect(text('[data-level="30"]')).toContain('1 rare to pick');
    expect(find('[data-level="50"]')!.dataset['state']).toBe('claimable');
    expect(find('[data-level="50"] app-held-item-icon')).not.toBeNull();
    expect(find('[data-level="70"] [data-claim]')).toBeNull();

    await click('[data-level="30"] [data-claim]');
    await answer(30, 2);
    expect(find('[data-reward-card]')).toBeNull();
    expect(snapshotHtml(find('[data-rare-choice]')!)).toMatchSnapshot();
    expect(find('[data-choose]')!.hasAttribute('disabled')).toBe(true);

    await click('[data-option="choice-specs"]');
    expect(text('[data-choose]')).toBe('Choose Choice Specs');
    await click('[data-choose]');
    const body = await chosen(30, { itemId: 'choice-specs', money: null }, [
      rareReward(30, DONE),
      rareReward(50),
    ]);
    expect(body).toEqual({ itemId: 'choice-specs' });
    expect(find('[data-rare-choice]')).toBeNull();
    expect(toasts().map(({ message }) => message)).toEqual(['Choice Specs: in your Bag.']);
    expect(text('[data-level="30"]')).toContain('Claimed');
  });

  it('claims them all and then opens the rare items one by one; closing leaves one for later', async () => {
    const rewards = [levelReward(7, { state: 'claimable' }), rareReward(30), rareReward(50)];
    const { find, text, click, answer, http } = await setup({
      list: rewardList({ level: 52, rewards }),
    });

    await click('[data-claim-all]');
    expect(find('[data-rare-choice]')).toBeNull();
    await answer(7, 2);
    expect(text('[data-rare-choice] h2')).toBe('Level 30 reward');
    await click('[data-rare-choice] [data-close-x]');
    expect(text('[data-rare-choice] h2')).toBe('Level 50 reward');
    await click('[data-rare-choice] [data-close-x]');

    expect(find('[data-rare-choice]')).toBeNull();
    expect(find('[data-level="30"] [data-claim]')).not.toBeNull();
    http.expectNone(({ url }) => url.endsWith('/choice'));
  });

  it('says so when what there is to choose has changed, or it fails', async () => {
    const { text, click, http, settle, find } = await setup({
      list: rewardList({ level: 30, rewards: [rareReward(30)] }),
    });
    await click('[data-level="30"] [data-claim]');
    await click('[data-option="life-orb"]');
    await click('[data-choose]');
    http.expectOne(`${REWARDS_URL}/30/choice`).flush('no', { status: 400, statusText: 'No' });
    await settle();
    const options = ['choice-band', 'choice-specs', 'leftovers'];
    http.expectOne(REWARDS_URL).flush(rewardList({ rewards: [rareReward(30, { options })] }));
    await settle();
    expect(text('[data-rare-note]')).toContain('has changed');
    expect(find('[data-option="leftovers"]')).not.toBeNull();
    expect(find('[data-choose]')!.hasAttribute('disabled')).toBe(true);

    await click('[data-option="leftovers"]');
    await click('[data-choose]');
    http.expectOne(`${REWARDS_URL}/30/choice`).error(new ProgressEvent('offline'));
    await settle();
    expect(text('[data-rare-note]')).toContain('could not be claimed');
    expect(text('[data-choose]')).toBe('Choose Leftovers');
  });

  it('offers what is left with few rare items, and money with none', async () => {
    const one = rareReward(30, { options: ['leftovers'] });
    const none = rareReward(50, { options: [], money: 10_000 });
    const { text, click, chosen, toasts } = await setup({
      list: rewardList({ level: 52, rewards: [one, none] }),
    });
    expect(text('[data-level="50"]')).toContain('₽10,000');
    await click('[data-level="30"] [data-claim]');
    expect(text('[data-rare-note]')).toBe('It is the last rare one you are missing.');
    await click('[data-rare-choice] [data-close-x]');

    await click('[data-level="50"] [data-claim]');
    expect(text('[data-rare-money]')).toBe('+₽10,000');
    await click('[data-choose]');
    const paid = [rareReward(30, DONE), rareReward(50, DONE)];
    expect(await chosen(50, { itemId: null, money: 10_000 }, paid)).toEqual({ itemId: null });
    expect(toasts().map(({ message }) => message)).toEqual(['You got ₽10,000.']);
  });

  it('refuses the last reward with the Boxes full', async () => {
    const list = rewardList({
      level: 100,
      pending: 2,
      boxesFull: true,
      rewards: [levelReward(99, { state: 'claimable' }), lastReward({ state: 'claimable' })],
    });
    const { find, text, click, answer, http } = await setup({
      list,
      reputation: { level: 100, points: 0, next: 0 },
    });
    expect(text('.pg-card')).toContain('Max level');

    await click('[data-claim-all]');
    await answer(99, 1);
    expect(find('[data-boxes-full]')).not.toBeNull();
    http.expectNone(`${REWARDS_URL}/100/claim`);
    await click('[data-boxes-full] [data-ok]');
    await click('[data-last] [data-claim]');
    expect(find('[data-boxes-full]')).not.toBeNull();
  });

  it('warns when the server says the Boxes are full', async () => {
    const list = rewardList({ rewards: [lastReward({ state: 'claimable' })] });
    const { find, click, refuse } = await setup({ list });

    await click('[data-last] [data-claim]');
    await refuse(100, 422);

    expect(find('[data-boxes-full]')).not.toBeNull();
  });

  it('says the list is loading, and lets ask again after a failure', async () => {
    const { find, click, http, settle } = await setup({ list: null });
    expect(find('p[role="status"]')!.textContent).toContain('Loading');

    http.expectOne(REWARDS_URL).flush('boom', { status: 500, statusText: 'Error' });
    await settle();
    await click('[data-retry]');
    http.expectOne(REWARDS_URL).flush(rewardList());
    await settle();

    expect(find('[data-level="6"]')).not.toBeNull();
  });
});
