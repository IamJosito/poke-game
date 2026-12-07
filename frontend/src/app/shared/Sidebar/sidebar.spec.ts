import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AUTH_URL } from '../../services/auth.service';
import { AuthStore } from '../../store/auth.store';
import { snapshotHtml } from '../../testing/html';
import { ASH_SESSION, storeSession } from '../../testing/session';
import { SidebarComponent } from './sidebar';

describe('SidebarComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  async function setup(trainerSprite: string | null = null, loggedIn = true) {
    storeSession(
      loggedIn ? { ...ASH_SESSION, user: { ...ASH_SESSION.user, trainerSprite } } : null,
    );
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    const fixture = TestBed.createComponent(SidebarComponent);
    const navigated = vi.fn();
    const cardRequested = vi.fn();
    const boxRequested = vi.fn();
    fixture.componentInstance.boxRequested.subscribe(boxRequested);
    fixture.componentInstance.navigated.subscribe(navigated);
    fixture.componentInstance.cardRequested.subscribe(cardRequested);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const options = () =>
      [...element.querySelectorAll('a, button')].map((option) => option.textContent?.trim());
    return {
      fixture,
      element,
      navigated,
      cardRequested,
      boxRequested,
      options,
      http: TestBed.inject(HttpTestingController),
    };
  }

  it('shows the trainer and the pages they can go to, each with its icon', async () => {
    const { element, options } = await setup('lyra');

    expect(element.querySelector('[data-testid="sidebar-user"]')?.textContent).toBe('ash');
    expect(element.querySelector('img')?.getAttribute('src')).toBe('/assets/trainers/lyra.png');
    expect(options()).toEqual([
      'Home',
      'Pokédex',
      'Shop',
      'Pokémon Box',
      'Trainer card',
      'Settings',
      'Mute sound',
      'Log out',
    ]);
    expect(element.querySelectorAll('svg path')).toHaveLength(8);
    expect([...element.querySelectorAll('a')].map((link) => link.getAttribute('href'))).toEqual([
      '/',
      '/pokedex',
      '/shop',
      '/settings',
    ]);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('offers guests to log in, and closes a drawer around it', async () => {
    const { element, options, navigated } = await setup(null, false);

    expect(element.querySelector('[data-testid="sidebar-user"]')?.textContent).toBe(
      'Guest trainer',
    );
    expect(options()).toEqual([
      'Home',
      'Pokédex',
      'Shop',
      'Pokémon Box',
      'Trainer card',
      'Settings',
      'Mute sound',
      'Log in',
    ]);

    element.querySelector<HTMLButtonElement>('[data-testid="log-in"]')!.click();

    expect(navigated).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(AuthStore).dialog()).toBe('login');
  });

  it('marks the page the trainer is on', async () => {
    const { fixture, element } = await setup();

    await TestBed.inject(Router).navigateByUrl('/pokedex');
    await fixture.whenStable();

    const active = [...element.querySelectorAll('a')].filter((link) =>
      link.classList.contains('bg-dex-orange'),
    );
    expect(active.map((link) => link.getAttribute('href'))).toEqual(['/pokedex']);
  });

  it('tells a drawer around it that something was chosen', async () => {
    const { element, navigated } = await setup();

    element.querySelector<HTMLAnchorElement>('a[href="/settings"]')!.click();

    expect(navigated).toHaveBeenCalledTimes(1);
  });

  it('asks for the trainer card', async () => {
    const { element, cardRequested } = await setup();

    element.querySelector<HTMLButtonElement>('[data-testid="open-card"]')!.click();

    expect(cardRequested).toHaveBeenCalledTimes(1);
  });

  it('asks for the Box', async () => {
    const { element, boxRequested } = await setup();

    element.querySelector<HTMLButtonElement>('[data-testid="open-box"]')!.click();

    expect(boxRequested).toHaveBeenCalledTimes(1);
  });

  it('mutes the sound from the menu', async () => {
    const { element, fixture } = await setup();

    element.querySelector<HTMLButtonElement>('app-sound-toggle button')!.click();
    await fixture.whenStable();

    expect(element.querySelector('app-sound-toggle button')?.textContent?.trim()).toBe(
      'Turn sound on',
    );
  });

  it('logs out', async () => {
    const { element, navigated, http } = await setup();
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    [...element.querySelectorAll('button')]
      .find((button) => button.textContent?.trim() === 'Log out')!
      .click();

    expect(navigated).toHaveBeenCalledTimes(1);
    http.expectOne(`${AUTH_URL}/logout`).flush(null, { status: 204, statusText: 'No Content' });
  });
});
