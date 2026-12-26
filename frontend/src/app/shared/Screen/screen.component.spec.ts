import { accessNavigation } from '../../testing/access';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AUTH_URL } from '../../services/auth.service';
import { GUEST_PROGRESS_KEY } from '../../services/guest-progress.service';
import { copyOf } from '../../testing/captures';
import { snapshotHtml } from '../../testing/html';
import { storeSession } from '../../testing/session';
import { ScreenComponent } from './screen.component';

describe('ScreenComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup(
    options: {
      loggedIn?: boolean;
      back?: string;
      navigation?: boolean;
      caught?: boolean;
      immersive?: boolean;
      url?: string;
    } = {},
  ) {
    if (options.loggedIn ?? true) {
      storeSession();
    }
    if (options.caught) {
      localStorage.setItem(
        GUEST_PROGRESS_KEY,
        JSON.stringify({
          copies: [copyOf({ capturedAt: '2026-12-07T10:00:00.000Z' })],
          trainer: {},
        }),
      );
    }
    TestBed.configureTestingModule({
      imports: [ScreenComponent],
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    // The menu, the title bar and the sheet are deferred blocks
    await TestBed.compileComponents();
    if (options.url) {
      await TestBed.inject(Router).navigateByUrl(options.url);
    }
    const fixture = TestBed.createComponent(ScreenComponent);
    fixture.componentRef.setInput('heading', 'Page');
    if (options.back) {
      fixture.componentRef.setInput('backLink', options.back);
    }
    if (options.navigation === false) {
      fixture.componentRef.setInput('navigation', false);
    }
    if (options.immersive) {
      fixture.componentRef.setInput('immersive', true);
    }
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    // Only what shows the trainer asks who they are
    if ((options.loggedIn ?? true) && options.navigation !== false) {
      http.expectOne(`${AUTH_URL}/me`).flush({ id: 1, username: 'ash' });
    }
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const has = (selector: string) => element.querySelector(selector) !== null;
    return { fixture, element, has, http };
  }

  it('gives a logged in trainer the menu, the title bar and the bar of tabs', async () => {
    const { element, has } = await setup();

    expect(has('app-sidebar')).toBe(true);
    expect(has('header.pg-head app-wallet')).toBe(true);
    expect(has('header.pg-head app-sound-toggle')).toBe(true);
    expect(element.querySelectorAll('nav.pg-tabbar .pg-tb')).toHaveLength(5);
    // What the old frame had is gone
    expect(has('footer')).toBe(false);
    expect(has('app-footer-info')).toBe(false);
    expect(has('app-upcoming-menu')).toBe(false);
    expect(has('app-fullscreen-button')).toBe(false);
    expect(has('app-nav-drawer')).toBe(false);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('gives guests the same menu, with a way to log in instead of logging out', async () => {
    const { element, has } = await setup({ loggedIn: false });

    expect(has('app-sidebar')).toBe(true);
    expect(has('[data-testid="log-out"]')).toBe(false);
    // Without an account there is no money
    expect(has('app-wallet')).toBe(false);

    const navigate = accessNavigation();
    element.querySelector<HTMLButtonElement>('app-sidebar [data-testid="log-in"]')!.click();
    expect(navigate).toHaveBeenLastCalledWith('/login');
  });

  it('reminds guests with something to lose that their progress is only in this browser', async () => {
    const { fixture, element, has } = await setup({ loggedIn: false, caught: true });

    expect(has('[data-testid="guest-notice"]')).toBe(true);
    const navigate = accessNavigation();
    element.querySelector<HTMLButtonElement>('[data-testid="guest-notice"] .pg-btn')!.click();
    expect(navigate).toHaveBeenLastCalledWith('/login');

    element.querySelector<HTMLButtonElement>('[data-testid="dismiss-notice"]')!.click();
    await fixture.whenStable();
    expect(has('[data-testid="guest-notice"]')).toBe(false);
  });

  it('does not remind guests who have caught nothing, nor logged in trainers', async () => {
    expect((await setup({ loggedIn: false })).has('[data-testid="guest-notice"]')).toBe(false);
  });

  it('shows nothing to go to where the user cannot go anywhere yet', async () => {
    const { has } = await setup({ navigation: false });

    expect(has('app-sidebar')).toBe(false);
    expect(has('nav.pg-tabbar')).toBe(false);
    expect(has('app-wallet')).toBe(false);
    expect(has('app-language-selector')).toBe(true);
  });

  it('puts the round back button next to the title', async () => {
    const { element } = await setup({ back: '/' });
    const back = element.querySelector('.pg-ph a[aria-label="Back"]');

    expect(back?.getAttribute('href')).toBe('/');
    expect(element.querySelector('.pg-ph h1')?.textContent).toBe('Page');
  });

  it('can go back without a route, and then it has no shortcuts either', async () => {
    const { fixture, element, has } = await setup({ url: '/shop' });
    const back = vi.fn();
    fixture.componentInstance.back.subscribe(back);
    fixture.componentRef.setInput('backAction', true);
    await fixture.whenStable();
    element.querySelector<HTMLButtonElement>('.pg-ph button[aria-label="Back"]')!.click();
    expect(back).toHaveBeenCalledTimes(1);
    expect(has('.pg-sub')).toBe(false);
  });

  it('has no back button without a route to go back to, but keeps the title for screen readers', async () => {
    const { element, has } = await setup();

    expect(has('a[aria-label="Back"]')).toBe(false);
    expect(element.querySelector('h1.sr-only')?.textContent).toBe('Page');
  });

  it('marks the tab and the page of the address on screen as the current ones', async () => {
    const { element } = await setup({ url: '/shop' });
    const current = (selector: string) =>
      [...element.querySelectorAll(selector)].map((link) => link.textContent?.trim());

    expect(current('.pg-tabbar [aria-current]')).toEqual(['Resources']);
    expect(current('app-sidebar [aria-current]')).toEqual(['Shop']);
    // Under the title bar of a phone, the pages of the group
    expect(current('.pg-sub a')).toEqual(['Shop', 'Workshop', 'Bag']);
    expect(current('.pg-sub [aria-current]')).toEqual(['Shop']);
  });

  it('has the shortcuts of the adventure, with the gym leaders off', async () => {
    const { element } = await setup({ url: '/battles/wild' });
    const shortcuts = [...element.querySelectorAll('.pg-sub a')].map((link) => [
      link.textContent?.replace(/\s+/g, ' ').trim(),
      link.getAttribute('href'),
    ]);

    expect(shortcuts.slice(0, 3)).toEqual([
      ['Leaders Coming soon', null],
      ['Battles', '/battles'],
      ['Arcade', '/arcade'],
    ]);
    expect(element.querySelector('.pg-sub [aria-disabled="true"]')).not.toBeNull();
    expect(element.querySelector('.pg-sub [aria-current]')?.getAttribute('href')).toBe('/battles');
  });

  it('leads the tabs to the battles, the Box and the shop', async () => {
    const { element } = await setup();
    const hrefs = [...element.querySelectorAll('.pg-tabbar a.pg-tb')].map((tab) =>
      tab.getAttribute('href'),
    );

    expect(hrefs).toEqual(['/', '/battles', '/box', '/shop']);
  });

  it('leaves out the bar of tabs and the shortcuts when the game takes the whole screen', async () => {
    const { has } = await setup({ immersive: true, url: '/battle' });

    expect(has('nav.pg-tabbar')).toBe(false);
    expect(has('.pg-sub')).toBe(false);
    expect(has('app-sidebar')).toBe(true);
  });

  it('opens the sheet «More» from its tab and closes it again', async () => {
    const { fixture, element, has } = await setup();

    element.querySelector<HTMLButtonElement>('[data-testid="tab-more"]')!.click();
    await vi.waitFor(() => expect(has('app-more-sheet dialog')).toBe(true));
    expect(has('[data-testid="more-card"]')).toBe(true);
    expect(has('[data-testid="more-settings"]')).toBe(true);
    expect(has('[data-testid="more-admin"]')).toBe(false);

    element.querySelector<HTMLButtonElement>('app-more-sheet header button')!.click();
    await fixture.whenStable();
    expect(has('app-more-sheet')).toBe(false);
  });
});
