import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AUTH_URL } from '../../services/auth.service';
import { CAPTURES_URL, COPIES_URL } from '../../services/capture.service';
import { FIRST_GENERATION_URL } from '../../services/pokemon.service';
import { pokemonListResponse } from '../../testing/pokemon';
import { snapshotHtml } from '../../testing/html';
import { storeSession } from '../../testing/session';
import { ScreenComponent } from './screen.component';

describe('ScreenComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup(options: { loggedIn?: boolean; back?: string; navigation?: boolean } = {}) {
    if (options.loggedIn ?? true) {
      storeSession();
    }
    TestBed.configureTestingModule({
      imports: [ScreenComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    // The trainer card is a deferred block
    await TestBed.compileComponents();
    const fixture = TestBed.createComponent(ScreenComponent);
    fixture.componentRef.setInput('heading', 'Page');
    if (options.back) {
      fixture.componentRef.setInput('backLink', options.back);
    }
    if (options.navigation === false) {
      fixture.componentRef.setInput('navigation', false);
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

  it('gives a logged in trainer the menu with the Box and the links of the bottom bar', async () => {
    const { element, has } = await setup();

    expect(has('app-sidebar')).toBe(true);
    expect(has('header [data-testid="open-nav"]')).toBe(true);
    expect(has('app-sidebar [data-testid="open-box"]')).toBe(true);
    expect(has('footer app-footer-info')).toBe(true);
    // The sound button left the bottom bar to float over the page
    expect(has('footer app-sound-toggle')).toBe(false);
    expect(element.querySelector('main + app-sound-toggle')?.className).toContain('md:block');
    expect(has('app-nav-drawer')).toBe(false);
    // The trainer is not in the bottom bar any more
    expect(has('footer img')).toBe(false);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('shows guests no menu and no Box, but still the links and the version', async () => {
    const { has } = await setup({ loggedIn: false });

    expect(has('app-sidebar')).toBe(false);
    expect(has('[data-testid="open-nav"]')).toBe(false);
    expect(has('[data-testid="open-box"]')).toBe(false);
    expect(has('footer app-footer-info')).toBe(true);
  });

  it('shows nothing to go to where the user cannot go anywhere yet', async () => {
    const { has } = await setup({ navigation: false });

    expect(has('app-sidebar')).toBe(false);
    expect(has('[data-testid="open-box"]')).toBe(false);
    expect(has('app-footer-info')).toBe(false);
    expect(has('app-sound-toggle')).toBe(true);
  });

  it('floats the sound button on every screen for guests', async () => {
    const { element } = await setup({ loggedIn: false });

    expect(element.querySelector('main + app-sound-toggle')?.className).not.toContain('hidden');
  });

  it('puts the back button in the title bar, not in the bottom bar', async () => {
    const { element, has } = await setup({ back: '/' });
    const back = element.querySelector('header a[aria-label="Back"]');

    expect(back?.getAttribute('href')).toBe('/');
    expect(has('footer a[href="/"]')).toBe(false);
  });

  it('has no back button without a route to go back to', async () => {
    const { has } = await setup();

    expect(has('header a[aria-label="Back"]')).toBe(false);
  });

  it('opens the menu as a drawer on phones and closes it again', async () => {
    const { fixture, element, has } = await setup();
    const toggle = element.querySelector<HTMLButtonElement>('[data-testid="open-nav"]')!;

    toggle.click();
    await fixture.whenStable();
    expect(has('app-nav-drawer')).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');

    element.querySelector<HTMLButtonElement>('button[aria-label="Close the menu"]')!.click();
    // It slides out before it is removed
    TestBed.tick();
    expect(element.querySelector('app-nav-drawer dialog')?.classList).toContain(
      'nav-drawer-leaving',
    );
    await vi.waitFor(() => expect(has('app-nav-drawer')).toBe(false));
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });

  it('opens the trainer card from the menu', async () => {
    const { element, has } = await setup();

    element.querySelector<HTMLButtonElement>('app-sidebar [data-testid="open-card"]')!.click();

    await vi.waitFor(() => expect(has('app-trainer-card')).toBe(true));
  });

  it('opens the trainer card from the drawer, which closes', async () => {
    const { element, has } = await setup();

    element.querySelector<HTMLButtonElement>('[data-testid="open-nav"]')!.click();
    TestBed.tick();
    element.querySelector<HTMLButtonElement>('app-nav-drawer [data-testid="open-card"]')!.click();

    await vi.waitFor(() => expect(has('app-nav-drawer')).toBe(false));
    await vi.waitFor(() => expect(has('app-trainer-card')).toBe(true));
  });

  async function flushBox(
    http: HttpTestingController,
    fixture: { whenStable(): Promise<unknown> },
  ) {
    // The page is not stable until the Box has what it asked for
    await vi.waitFor(() => {
      TestBed.tick();
      http.expectOne(COPIES_URL).flush({ copies: [], boxSize: 30 });
    });
    http.expectOne(CAPTURES_URL).flush({ captures: [] });
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse());
    await fixture.whenStable();
  }

  it('opens the Box from the menu and closes it again', async () => {
    const { fixture, element, has, http } = await setup();

    element.querySelector<HTMLButtonElement>('app-sidebar [data-testid="open-box"]')!.click();
    await flushBox(http, fixture);
    expect(has('app-box dialog')).toBe(true);

    [...element.querySelectorAll('app-box button')]
      .find((button) => button.textContent?.trim() === 'Close')!
      .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await fixture.whenStable();
    expect(has('app-box')).toBe(false);
  });

  it('opens the Box from the drawer, which closes', async () => {
    const { fixture, element, has, http } = await setup();

    element.querySelector<HTMLButtonElement>('[data-testid="open-nav"]')!.click();
    TestBed.tick();
    element.querySelector<HTMLButtonElement>('app-nav-drawer [data-testid="open-box"]')!.click();

    await vi.waitFor(() => expect(has('app-nav-drawer')).toBe(false));
    await flushBox(http, fixture);
    expect(has('app-box dialog')).toBe(true);
  });
});
