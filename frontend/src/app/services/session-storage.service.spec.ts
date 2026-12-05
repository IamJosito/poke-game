import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ASH_SESSION, storeSession } from '../testing/session';
import { SESSION_STORAGE_KEY, SessionStorageService } from './session-storage.service';

describe('SessionStorageService', () => {
  afterEach(() => localStorage.clear());

  function setup(platform = 'browser') {
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: platform }] });
    return TestBed.inject(SessionStorageService);
  }

  it('restores the session saved by a previous visit', () => {
    storeSession();

    const storage = setup();

    expect({ token: storage.token(), user: storage.user() }).toMatchSnapshot();
  });

  it('saves and clears the session in localStorage', () => {
    const storage = setup();

    storage.save(ASH_SESSION);
    expect(JSON.parse(localStorage.getItem(SESSION_STORAGE_KEY)!)).toEqual(ASH_SESSION);

    storage.clear();
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
    expect(storage.token()).toBeNull();
    expect(storage.user()).toBeNull();
  });

  it.each(['not json', '{"token":1}', 'null'])('ignores a broken stored value: %s', (value) => {
    localStorage.setItem(SESSION_STORAGE_KEY, value);

    expect(setup().token()).toBeNull();
  });

  it('never touches localStorage on the server', () => {
    storeSession();
    const storage = setup('server');

    expect(storage.token()).toBeNull();
    storage.save({ ...ASH_SESSION, token: 'other' });
    storage.clear();
    expect(JSON.parse(localStorage.getItem(SESSION_STORAGE_KEY)!)).toEqual(ASH_SESSION);
  });
});
