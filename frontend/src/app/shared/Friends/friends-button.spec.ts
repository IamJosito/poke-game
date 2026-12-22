import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FriendStore } from '../../store/friend.store';
import { BRENDAN_REQUEST, BROCK, flushFriends } from '../../testing/friends';
import { snapshotHtml } from '../../testing/html';
import { storeSession } from '../../testing/session';
import { FriendsButtonComponent } from './friends-button';

describe('FriendsButtonComponent', () => {
  afterEach(() => localStorage.clear());

  it('counts the requests, and opens and closes the panel', async () => {
    storeSession();
    TestBed.configureTestingModule({
      imports: [FriendsButtonComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    // The panel is a deferred block
    await TestBed.compileComponents();
    const fixture = TestBed.createComponent(FriendsButtonComponent);
    const http = TestBed.inject(HttpTestingController);
    const store = TestBed.inject(FriendStore);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const button = element.querySelector('button')!;
    expect(button.getAttribute('aria-label')).toBe('Friends');
    expect(element.querySelector('[data-testid="friends-badge"]')).toBeNull();

    void store.load();
    await flushFriends(http, [BROCK], [BRENDAN_REQUEST]);
    await fixture.whenStable();
    expect(button.getAttribute('aria-label')).toBe('Friends: 1 pending request');
    expect(snapshotHtml(element)).toMatchSnapshot();

    void store.load();
    await flushFriends(http, [BROCK], [BRENDAN_REQUEST, { ...BRENDAN_REQUEST, id: 10 }]);
    await fixture.whenStable();
    expect(button.getAttribute('aria-label')).toBe('Friends: 2 pending requests');

    button.click();
    await fixture.whenStable();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    element.querySelector<HTMLButtonElement>('[data-testid="friends-close"]')!.click();
    await fixture.whenStable();
    expect(element.querySelector('app-friends-panel')).toBeNull();
  });
});
