import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { GameActivity } from '../../Minigames/game-activity';
import { FRIEND_ACTIVITY_URL } from '../../services/friend.service';
import { TAB_HEADER, tabName } from '../../services/tab-name';
import { FriendBattleStore } from '../../store/friend-battle.store';
import { settleFriends } from '../../testing/friends';
import { PlayerActivity } from './player-activity';

describe('PlayerActivity', () => {
  function setup() {
    const inside = signal(false);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: FriendBattleStore, useValue: { inside } },
      ],
    });
    const router = TestBed.inject(Router);
    const { arcade } = TestBed.inject(GameActivity);
    const http = TestBed.inject(HttpTestingController);
    return { inside, router, arcade, http, activity: TestBed.inject(PlayerActivity) };
  }

  it('comes from the screen that is open', async () => {
    const { inside, router, arcade, activity } = setup();
    const at = async (url: string) => {
      await router.navigateByUrl(url);
      return activity.current();
    };
    expect(activity.current()).toBeNull();
    expect(await at('/battle?mode=arcade')).toBe('battle');
    expect(await at('/battles/wild')).toBe('story');
    // Catching the first Pokémon of an account
    expect(await at('/minigames')).toBe('story');
    expect(await at('/arcade')).toBeNull();
    arcade.set('circle');
    expect(activity.current()).toBe('circle');

    // Over any page, which is still there afterwards
    inside.set(true);
    expect(activity.current()).toBe('battle');
    inside.set(false);
    expect(activity.current()).toBe('circle');
    arcade.set(null);
    expect(await at('/shop')).toBeNull();
  });

  it('tells one at a time, and then only what it is by then', async () => {
    const { router, http, activity } = setup();
    await router.navigateByUrl('/battles');
    void activity.tell();
    const first = http.expectOne(FRIEND_ACTIVITY_URL);
    expect(first.request.body).toEqual({ activity: 'story' });
    expect(first.request.headers.get(TAB_HEADER)).toBe(tabName());

    await router.navigateByUrl('/battle');
    void activity.tell();
    await router.navigateByUrl('/');
    void activity.tell();
    http.expectNone(FRIEND_ACTIVITY_URL);

    // Not even an error stops the last one
    first.flush(null, { status: 500, statusText: 'Error' });
    await settleFriends();
    const last = http.expectOne(FRIEND_ACTIVITY_URL);
    expect(last.request.body).toEqual({ activity: null });
    last.flush(null);
    await settleFriends();
    http.expectNone(FRIEND_ACTIVITY_URL);
  });
});
