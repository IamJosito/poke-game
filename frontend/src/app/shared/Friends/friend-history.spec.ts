import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { BattleHistory } from '../../models/friend-battle.model';
import { FRIENDS_URL } from '../../services/friend.service';
import { BROCK } from '../../testing/friends';
import { snapshotHtml } from '../../testing/html';
import { FriendHistoryComponent } from './friend-history';

const HISTORY: BattleHistory = {
  wins: 8,
  losses: 5,
  normal: { wins: 5, losses: 3 },
  even: { wins: 3, losses: 2 },
  latest: [
    { mode: 'even', won: true, forfeit: true, endedAt: '2026-12-20T12:00:00Z' },
    { mode: 'normal', won: false, forfeit: true, endedAt: '2026-12-18T12:00:00Z' },
  ],
};
const EMPTY: BattleHistory = {
  ...{ wins: 0, losses: 0, latest: [] },
  ...{ normal: { wins: 0, losses: 0 }, even: { wins: 0, losses: 0 } },
};

describe('FriendHistoryComponent', () => {
  function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(FriendHistoryComponent);
    fixture.componentRef.setInput('friend', BROCK);
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const element = fixture.nativeElement as HTMLElement;
    const request = () => http.expectOne(`${FRIENDS_URL}/2/battles`);
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const texts = (selector: string) =>
      [...element.querySelectorAll(selector)].map((one) =>
        one.textContent!.replace(/\s+/g, ' ').trim(),
      );
    return { element, request, settle, texts, closed };
  }

  it('tells the battles won and lost, by mode, and the last ones', async () => {
    const { element, request, settle, texts, closed } = setup();
    expect(texts('[data-nothing]')).toEqual(['Loading the history…']);
    request().flush(HISTORY);
    await settle();

    expect(element.querySelector('h2')!.textContent).toBe('History with Brock');
    expect(texts('[data-total]')).toEqual(['8Wins', '5Losses', '62 %Win rate']);
    expect(texts('[data-mode]')).toEqual(['Normal5 W · 3 L', 'Even3 W · 2 L']);
    // Only the friend is told to have given up
    expect(texts('[data-latest] .pg-li')).toEqual([
      'Dec 20Even Brock forfeited Win',
      'Dec 18NormalLoss',
    ]);
    expect(snapshotHtml(element)).toMatchSnapshot();
    element.querySelector<HTMLElement>('[data-cancel]')!.click();
    expect(closed).toHaveBeenCalled();
  });

  it('says so when there are no battles', async () => {
    const { request, settle, texts } = setup();
    request().flush(EMPTY);
    await settle();
    expect(texts('[data-total]')).toEqual(['0Wins', '0Losses', '–Win rate']);
    expect(texts('[data-nothing]')).toEqual(['You have not battled each other yet.']);
  });

  it('can be asked for again when it fails', async () => {
    const { element, request, settle, texts } = setup();
    request().flush(null, { status: 500, statusText: 'No' });
    await settle();
    expect(texts('[data-nothing] p')).toEqual(['The history could not be loaded']);
    element.querySelector<HTMLElement>('[data-retry]')!.click();
    request().flush(HISTORY);
    await settle();
    expect(texts('[data-total]')[0]).toBe('8Wins');
  });
});
