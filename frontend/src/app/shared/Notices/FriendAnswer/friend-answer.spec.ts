import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Notice } from '../../../models/notice.model';
import { FIRST_GENERATION_URL } from '../../../services/pokemon.service';
import { FriendStore } from '../../../store/friend.store';
import { BROCK, flushFriends } from '../../../testing/friends';
import { snapshotHtml } from '../../../testing/html';
import { pokemonListResponse } from '../../../testing/pokemon';
import { storeSession } from '../../../testing/session';
import { TOAST_DURATION_MS } from '../../Toast/toast.service';
import { FriendAnswerComponent } from './friend-answer';

const NOTICE: Notice = {
  id: 1,
  createdAt: '2026-12-22T10:00:00Z',
  kind: 'TRADE_ACCEPTED',
  friendId: 2,
  username: 'Brock',
  trainerSprite: 'brock',
  pokemonId: 1,
  evolvedTo: null,
};

describe('FriendAnswerComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.useRealTimers();
  });

  async function setup(notice: Partial<Notice> = {}) {
    storeSession();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(FriendAnswerComponent);
    fixture.componentRef.setInput('notice', { ...NOTICE, ...notice });
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse('haunter', 'gengar'));
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const text = () => element.querySelector('p')!.textContent!.trim();
    return { fixture, element, closed, http, text };
  }

  it.each([
    [{}, true, 'Brock has accepted your request. You received Haunter.'],
    [
      { evolvedTo: 2 },
      true,
      'Brock has accepted your request. You received Haunter, which evolved into Gengar.',
    ],
    [
      { kind: 'TRADE_REJECTED' },
      false,
      'Brock has declined your request. Haunter is back in your Box.',
    ],
    [{ kind: 'GIFT_ACCEPTED' }, true, 'Brock has kept your gift.'],
    [
      { kind: 'GIFT_REJECTED' },
      false,
      'Brock has declined your gift. Haunter is back in your Box.',
    ],
  ] as [Partial<Notice>, boolean, string][])('tells %o', async (notice, green, said) => {
    const { element, text } = await setup(notice);
    expect(text()).toBe(said);
    expect(element.querySelector('.pg-toast')!.classList.contains('pg-gr')).toBe(green);
    expect(element.querySelector('.pg-toast')!.classList.contains('pg-rd')).toBe(!green);
  });

  it('shows whether the friend is online now', async () => {
    const { fixture, element, http } = await setup();
    expect(element.querySelector('[data-online="false"]')).not.toBeNull();
    void TestBed.inject(FriendStore).load();
    await flushFriends(http, [BROCK]);
    await fixture.whenStable();
    expect(element.querySelector('[data-online="true"]')).not.toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('closes when pressed, or on its own like the other toasts', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(FriendAnswerComponent);
    fixture.componentRef.setInput('notice', NOTICE);
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    TestBed.tick();
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('[data-close-answer]')!
      .click();
    expect(closed).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(TOAST_DURATION_MS);
    expect(closed).toHaveBeenCalledTimes(2);
  });
});
