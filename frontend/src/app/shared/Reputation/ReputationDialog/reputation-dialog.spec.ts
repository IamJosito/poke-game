import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Reputation, RewardList } from '../../../models/reputation.model';
import { REWARDS_URL } from '../../../services/reputation.service';
import { snapshotHtml } from '../../../testing/html';
import { levelReward, lastReward, rewardList } from '../../../testing/reputation';
import { storeSession } from '../../../testing/session';
import { CaptureStore } from '../../../store/capture.store';
import { PHONE_SCREEN } from '../../phone-screen';
import { ReputationDialogComponent } from './reputation-dialog';

describe('ReputationDialogComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup({
    reputation = { level: 8, points: 160, next: 2150 } as Reputation,
    list = rewardList() as RewardList | null,
    phone = false,
    page = false,
  } = {}) {
    storeSession();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PHONE_SCREEN, useValue: () => phone },
        // The real one asks for the captures, which these tests have nothing to say about
        { provide: CaptureStore, useValue: { reload: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(ReputationDialogComponent);
    fixture.componentRef.setInput('reputation', reputation);
    if (page) {
      fixture.componentRef.setInput('page', true);
    }
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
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
    return { element, closed, http, find, text, click, answer, refuse, settle };
  }

  it('shows the level, the pending rewards and the reward of each level', async () => {
    const { element, find, text } = await setup();

    expect(text('[data-bar]')).toBe('LEVEL 8160 / 2,150');
    expect(text('[data-pending]')).toBe('2 to claim');
    expect(find('[data-level="6"]')!.textContent).toContain('Claimed');
    expect(find('[data-level="7"] [data-claim]')).not.toBeNull();
    expect(find('[data-level="9"] [data-claim]')).toBeNull();
    expect(text('[data-last]')).toContain('Level 100');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('claims one reward and offers the next one, until none is left', async () => {
    const { element, find, text, click, answer } = await setup();

    await click('[data-level="7"] [data-claim]');
    expect(find('[data-level="8"] [data-claim]')!.hasAttribute('disabled')).toBe(true);
    await answer(7, 1);
    expect(text('[data-saved]')).toBe('Saved in your wallet. You have 1 reward left to claim.');
    expect(find('[data-level="7"] [data-claim]')).toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();

    await click('[data-next]');
    await answer(8, 0);
    expect(text('[data-saved]')).toBe('Saved in your Bag. You have no rewards left to claim.');
    expect(find('[data-next]')).toBeNull();
    await click('[data-reward-card] [data-ok]');
    expect(find('[data-reward-card]')).toBeNull();
  });

  it('is a list on phones, with the last level as its last row', async () => {
    const { element, find } = await setup({ phone: true });

    expect(find('app-reward-rows')).not.toBeNull();
    expect(find('app-reward-cells')).toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('refuses the last reward with the Boxes full, without chaining to it', async () => {
    const list = rewardList({
      level: 100,
      pending: 2,
      boxesFull: true,
      rewards: [levelReward(99, { state: 'claimable' }), lastReward({ state: 'claimable' })],
    });
    const { element, find, text, click, answer, http } = await setup({
      list,
      reputation: { level: 100, points: 0, next: 0 },
    });
    expect(text('[data-bar]')).toBe('MAX LEVEL');
    expect(text('[data-blocked]')).toContain('Boxes full');
    expect(find('[data-last]')).toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();

    await click('[data-level="99"] [data-claim]');
    await answer(99, 1);
    await click('[data-next]');
    expect(find('[data-reward-card]')).toBeNull();
    expect(find('[data-boxes-full]')).not.toBeNull();
    http.expectNone(`${REWARDS_URL}/100/claim`);
    await click('[data-boxes-full] [data-ok]');
    expect(find('[data-boxes-full]')).toBeNull();
    await click('[data-blocked] [data-claim]');
    expect(find('[data-boxes-full]')).not.toBeNull();
  });

  it('warns when the server says the Boxes are full', async () => {
    const list = rewardList({ rewards: [lastReward({ state: 'claimable' })] });
    const { find, click, refuse } = await setup({ list });

    await click('[data-last] [data-claim]');
    await refuse(100, 422);
    expect(find('[data-boxes-full]')).not.toBeNull();
    expect(find('[data-blocked]')).not.toBeNull();
  });

  it('loads the list again when a reward was already claimed, and says other failures', async () => {
    const { find, click, refuse, http, settle } = await setup();

    await click('[data-level="7"] [data-claim]');
    await refuse(7, 409);
    http.expectOne(REWARDS_URL).flush(rewardList({ pending: 1 }));
    await settle();
    expect(find('[data-reward-card]')).toBeNull();

    await click('[data-level="7"] [data-claim]');
    await refuse(7, 500);
    expect(find('[role="alert"]')!.textContent).toContain('could not be claimed');
  });

  it('says the list is loading, and lets ask again after a failure', async () => {
    const { element, find, click, http, settle } = await setup({ list: null });
    expect(find('[role="status"]')!.textContent).toContain('Loading');

    http.expectOne(REWARDS_URL).flush('boom', { status: 500, statusText: 'Error' });
    await settle();
    expect(snapshotHtml(element)).toMatchSnapshot();

    await click('[data-retry]');
    http.expectOne(REWARDS_URL).flush(rewardList());
    await settle();
    expect(find('app-reward-cells')).not.toBeNull();
  });

  it('closes with the cross, Escape or a click outside, but not one inside', async () => {
    const { element, closed } = await setup();
    const dialog = element.querySelector('dialog')!;
    vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue({
      left: 100,
      right: 300,
      top: 100,
      bottom: 300,
    } as DOMRect);
    const mouse = (type: string, clientX: number, clientY: number) =>
      dialog.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX, clientY }));

    mouse('pointerdown', 200, 200);
    mouse('click', 200, 200);
    expect(closed).not.toHaveBeenCalled();

    mouse('pointerdown', 50, 50);
    mouse('click', 50, 50);
    element.querySelector<HTMLElement>('[data-close-x]')!.click();
    const cancel = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(closed).toHaveBeenCalledTimes(3);
  });

  it('as a page has no cross, and a click outside does not close it', async () => {
    const { element, closed } = await setup({ page: true });
    const dialog = element.querySelector('dialog')!;
    vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue({
      left: 100,
      right: 300,
      top: 100,
      bottom: 300,
    } as DOMRect);

    expect(dialog.classList).toContain('page-dialog');
    expect(element.querySelector('[data-close-x]')).toBeNull();
    dialog.dispatchEvent(
      new MouseEvent('pointerdown', { bubbles: true, clientX: 50, clientY: 50 }),
    );
    dialog.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 50, clientY: 50 }));
    expect(closed).not.toHaveBeenCalled();
  });
});
