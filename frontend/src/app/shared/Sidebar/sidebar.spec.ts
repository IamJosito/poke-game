import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AUTH_URL } from '../../services/auth.service';
import { AuthStore } from '../../store/auth.store';
import { snapshotHtml } from '../../testing/html';
import { ASH_SESSION, OAK_ADMIN_SESSION, storeSession } from '../../testing/session';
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
      'Supplies',
      'Bag',
      'Training',
      'Pokémon Box',
      'Trainer card',
      'Settings',
      'Mute sound',
      'Log out',
    ]);
    expect(element.querySelectorAll('svg path')).toHaveLength(11);
    expect([...element.querySelectorAll('a')].map((link) => link.getAttribute('href'))).toEqual([
      '/',
      '/pokedex',
      '/bag',
      '/training',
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
      'Supplies',
      'Bag',
      'Training',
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

describe('SidebarComponent for an admin', () => {
  afterEach(() => localStorage.clear());

  async function setup(url = '/', session = OAK_ADMIN_SESSION) {
    storeSession(session);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    await TestBed.inject(Router).navigateByUrl(url);
    const fixture = TestBed.createComponent(SidebarComponent);
    const navigated = vi.fn();
    fixture.componentInstance.navigated.subscribe(navigated);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const panel = element.querySelector<HTMLButtonElement>('[data-testid="admin-panel"]')!;
    const sections = () =>
      [...element.querySelectorAll<HTMLAnchorElement>('#sidebar-admin-sections a')].map((link) => [
        link.textContent?.trim(),
        link.getAttribute('href'),
      ]);
    return { fixture, element, panel, sections, navigated };
  }

  it('shows the admin panel above the settings, closed until it is pressed', async () => {
    const { fixture, element, panel, sections, navigated } = await setup();
    const labels = [...element.querySelectorAll('a, button')].map((option) =>
      option.textContent?.trim(),
    );
    expect(labels.indexOf('Admin panel')).toBe(labels.indexOf('Settings') - 1);
    expect(panel.getAttribute('aria-expanded')).toBe('false');
    expect(sections()).toEqual([]);

    panel.click();
    await fixture.whenStable();

    expect(panel.getAttribute('aria-expanded')).toBe('true');
    expect(sections()).toEqual([
      ['Manage users', '/admin/users'],
      ['Manage resources', '/admin/resources'],
      ['Give Pokémon', '/admin/give-pokemon'],
      ['Saved batches', '/admin/sets'],
      ['Prices', '/admin/prices'],
      ['Change history', '/admin/history'],
    ]);
    expect(snapshotHtml(element.querySelector('#sidebar-admin-sections')!)).toMatchSnapshot();

    element.querySelector<HTMLAnchorElement>('#sidebar-admin-sections a')!.click();
    expect(navigated).toHaveBeenCalled();

    panel.click();
    await fixture.whenStable();
    expect(sections()).toEqual([]);
  });

  it('only offers a tester the saved batches', async () => {
    const { panel, sections } = await setup('/admin/sets', {
      ...OAK_ADMIN_SESSION,
      user: { ...OAK_ADMIN_SESSION.user, role: 'TESTER' },
    });

    expect(panel).not.toBeNull();
    expect(sections()).toEqual([['Saved batches', '/admin/sets']]);
  });

  it('starts open while a section of the panel is on screen', async () => {
    const { panel, sections } = await setup('/admin/users');

    expect(panel.getAttribute('aria-expanded')).toBe('true');
    expect(sections()).toHaveLength(6);
  });
  it('opens the shop and the workshop under Supplies', async () => {
    const { fixture, element, navigated } = await setup();
    const supplies = element.querySelector<HTMLButtonElement>('[data-testid="supplies"]')!;
    expect(element.querySelector('a[href="/shop"]')).toBeNull();

    supplies.click();
    await fixture.whenStable();

    expect(supplies.getAttribute('aria-expanded')).toBe('true');
    expect(
      [...element.querySelectorAll('#sidebar-supplies-sections a')].map((link) => [
        link.getAttribute('href'),
        link.textContent?.trim(),
      ]),
    ).toEqual([
      ['/shop', 'Shop'],
      ['/workshop', 'Workshop'],
    ]);
    element.querySelector<HTMLAnchorElement>('a[href="/workshop"]')!.click();
    expect(navigated).toHaveBeenCalled();
  });
});
