import { TestBed } from '@angular/core/testing';
import { GUEST_PROGRESS_KEY } from '../services/guest-progress.service';
import { SessionStorageService } from '../services/session-storage.service';
import { ASH_SESSION, storeSession } from '../testing/session';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  const root = document.documentElement;
  const shown = () => root.getAttribute('data-theme');

  afterEach(() => {
    localStorage.clear();
    root.removeAttribute('data-theme');
  });

  function setup() {
    const service = TestBed.inject(ThemeService);
    TestBed.tick();
    return service;
  }

  it('puts Kanto on the root when nothing was chosen', () => {
    const service = setup();

    expect(shown()).toBe('kanto');
    expect(service.worn()).toBe('kanto');
  });

  it('follows the theme of the account, also when another device changes it', () => {
    storeSession({ ...ASH_SESSION, user: { ...ASH_SESSION.user, theme: 'league' } });
    setup();
    const steps = [shown()];

    const session = TestBed.inject(SessionStorageService);
    session.save({ ...ASH_SESSION, user: { ...ASH_SESSION.user, theme: 'forest' } });
    TestBed.tick();
    steps.push(shown());
    // A theme the app does not have is Kanto
    session.save({ ...ASH_SESSION, user: { ...ASH_SESSION.user, theme: 'johto' } });
    TestBed.tick();
    steps.push(shown());

    expect(steps).toMatchSnapshot();
  });

  it('wears the theme kept in this browser without an account', () => {
    localStorage.setItem(GUEST_PROGRESS_KEY, JSON.stringify({ trainer: { theme: 'cerulean' } }));
    setup();

    expect(shown()).toBe('cerulean');
  });

  it('shows a theme being tried instead, and the worn one again after', () => {
    const service = setup();

    service.tryOn('cinnabar');
    TestBed.tick();
    expect(shown()).toBe('cinnabar');
    expect(service.worn()).toBe('kanto');

    service.stopTrying();
    TestBed.tick();
    expect(shown()).toBe('kanto');
  });
});
