import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FRIEND_LIST_VIEW_KEY, FriendListViewService } from './friend-list-view.service';

describe('FriendListViewService', () => {
  afterEach(() => localStorage.clear());

  function start(platform = 'browser') {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: platform }] });
    return TestBed.inject(FriendListViewService);
  }

  it('remembers the folded groups and whether who is offline is hidden', () => {
    const view = start();
    expect([[...view.folded()], view.hideOffline()]).toEqual([[], false]);
    view.fold(['5', '6', 'general'], true);
    view.fold(['6'], false);
    view.toggleOffline();

    const again = start();
    expect([[...again.folded()], again.hideOffline()]).toEqual([['5', 'general'], true]);
    again.toggleOffline();
    expect(start().hideOffline()).toBe(false);
  });

  it('starts over when what is kept is broken', () => {
    for (const broken of ['{', '7', '{"folded":"5","hideOffline":"yes"}']) {
      localStorage.setItem(FRIEND_LIST_VIEW_KEY, broken);
      const view = start();
      expect([[...view.folded()], view.hideOffline()], broken).toEqual([[], false]);
    }
  });

  it('keeps nothing in the server', () => {
    const view = start('server');
    view.fold(['5'], true);
    expect(view.folded().has('5')).toBe(true);
    expect(localStorage.getItem(FRIEND_LIST_VIEW_KEY)).toBeNull();
  });
});
