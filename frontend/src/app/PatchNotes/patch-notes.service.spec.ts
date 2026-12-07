import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { storeSession } from '../testing/session';
import { APP_VERSION } from '../version';
import { PATCH_NOTES_SEEN_KEY, PatchNotesService } from './patch-notes.service';

describe('PatchNotesService', () => {
  afterEach(() => localStorage.clear());

  const seenBy = (userId: number) => localStorage.getItem(`${PATCH_NOTES_SEEN_KEY}.${userId}`);

  it('opens the notes on its own the first time a user logs in after an update', () => {
    const service = TestBed.inject(PatchNotesService);

    service.announceIfNew(1);

    expect(service.open()).toBe(true);
    expect(service.announced()).toBe(true);
  });

  it('does not open them again for a user who has read them, but does for another', () => {
    storeSession();
    const service = TestBed.inject(PatchNotesService);
    service.announceIfNew(1);

    service.close();
    expect(service.open()).toBe(false);
    expect(service.announced()).toBe(false);
    expect(seenBy(1)).toBe(APP_VERSION);

    service.announceIfNew(1);
    expect(service.open()).toBe(false);
    service.announceIfNew(2);
    expect(service.open()).toBe(true);
  });

  it('opens them again for a user who read the notes of an older version', () => {
    localStorage.setItem(`${PATCH_NOTES_SEEN_KEY}.1`, '0.0.1');
    const service = TestBed.inject(PatchNotesService);

    service.announceIfNew(1);

    expect(service.open()).toBe(true);
  });

  it('opens them when the user asks, without saying they are new, and without a session', () => {
    const service = TestBed.inject(PatchNotesService);
    service.announceIfNew(1);

    service.show();
    expect(service.announced()).toBe(false);
    expect(service.open()).toBe(true);

    service.close();
    expect(service.open()).toBe(false);
    expect(seenBy(1)).toBeNull();
  });

  it('skips the notes of a new account', () => {
    const service = TestBed.inject(PatchNotesService);

    service.markSeen(3);
    service.announceIfNew(3);

    expect(service.open()).toBe(false);
  });

  it('remembers nothing on the server', () => {
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: 'server' }] });
    const service = TestBed.inject(PatchNotesService);

    service.markSeen(1);
    service.announceIfNew(1);

    expect(seenBy(1)).toBeNull();
    expect(service.open()).toBe(true);
  });
});
