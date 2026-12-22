import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Reputation, RewardList } from '../../models/reputation.model';
import { REWARDS_URL } from '../../services/reputation.service';
import { CaptureStore } from '../../store/capture.store';
import { ReputationStore } from '../../store/reputation.store';
import { snapshotHtml } from '../../testing/html';
import { lastReward, levelReward, rewardList } from '../../testing/reputation';
import { storeSession } from '../../testing/session';
import { ReputationPageComponent } from './reputation-page.component';

describe('ReputationPageComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup({
    reputation = { level: 8, points: 160, next: 2150 } as Reputation,
    list = rewardList() as RewardList | null,
  } = {}) {
    storeSession();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        // The real one asks for the captures, which these tests have nothing to say about
        { provide: CaptureStore, useValue: { reload: vi.fn() } },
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
    return { element, http, find, text, click, answer, refuse, settle };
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
