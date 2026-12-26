import { accessNavigation } from '../../testing/access';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AUTH_URL } from '../../services/auth.service';
import { AuthStore } from '../../store/auth.store';
import { ReputationStore } from '../../store/reputation.store';
import { snapshotHtml } from '../../testing/html';
import { ASH_SESSION, OAK_ADMIN_SESSION, storeSession } from '../../testing/session';
import { SidebarComponent } from './sidebar';

describe('SidebarComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  async function setup(
    trainerSprite: string | null = null,
    loggedIn = true,
    session = ASH_SESSION,
    url = '/',
  ) {
    storeSession(loggedIn ? { ...session, user: { ...session.user, trainerSprite } } : null);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    await TestBed.inject(Router).navigateByUrl(url);
    const fixture = TestBed.createComponent(SidebarComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const links = () =>
      [...element.querySelectorAll('a.pg-ni')].map((link) => [
        link.querySelector('span.min-w-0')?.textContent?.trim(),
        link.getAttribute('href'),
      ]);
    const subtitle = () =>
      element.querySelector('[data-testid="sidebar-subtitle"]')?.textContent?.trim();
    return { fixture, element, links, subtitle, http: TestBed.inject(HttpTestingController) };
  }

  it('shows the pages in four groups, each with its icon, and who is playing', async () => {
    const { element, links } = await setup('lyra');

    expect(element.querySelector('[data-testid="sidebar-user"]')?.textContent?.trim()).toBe('ash');
    expect(element.querySelector('.pg-ava img')?.getAttribute('src')).toBe(
      '/assets/trainers/lyra.png',
    );
    expect(
      [...element.querySelectorAll('h4')].map((heading) => heading.textContent?.trim()),
    ).toEqual(['Adventure', 'Pokémon', 'Resources', 'System']);
    expect(links()).toEqual([
      ['Home', '/'],
      ['Gym Leaders Coming soon', null],
      ['Pokémon Battles', '/battles'],
      ['Arcade mode', '/arcade'],
      ['Gathering', '/idle'],
      ['Training', '/training'],
      ['Pokédex', '/pokedex'],
      ['Pokémon Box', '/box'],
      ['Trainer card', '/card'],
      ['Shop', '/shop'],
      ['Workshop', '/workshop'],
      ['Bag', '/bag'],
      ['Settings', '/settings'],
    ]);
    expect(element.querySelectorAll('a.pg-ni svg')).toHaveLength(13);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('offers guests to log in, under «Guest trainer» and «No account»', async () => {
    const { element, subtitle } = await setup(null, false);

    expect(element.querySelector('[data-testid="sidebar-user"]')?.textContent?.trim()).toBe(
      'Guest trainer',
    );
    expect(subtitle()).toBe('No account');
    expect(element.querySelector('[data-testid="log-out"]')).toBeNull();

    const navigate = accessNavigation();
    element.querySelector<HTMLButtonElement>('[data-testid="log-in"]')!.click();

    expect(navigate).toHaveBeenLastCalledWith('/login');
  });

  it('tells the level of the trainer once the reputation is known', async () => {
    const { fixture, subtitle } = await setup();
    expect(subtitle()).toBe('Trainer');

    TestBed.inject(ReputationStore).receive({ level: 3, points: 47, next: 120 });
    await fixture.whenStable();

    expect(subtitle()).toBe('Trainer · Lv. 3');
  });

  it('marks the page the trainer is on, also when it is a page inside it', async () => {
    const { fixture, element } = await setup();
    const current = () =>
      [...element.querySelectorAll('[aria-current]')].map((link) => link.getAttribute('href'));
    expect(current()).toEqual(['/']);

    await TestBed.inject(Router).navigateByUrl('/idle/farm');
    await fixture.whenStable();

    expect(current()).toEqual(['/idle']);
  });

  it('shows the gym leaders off, as they cannot be opened yet', async () => {
    const { element } = await setup();
    const leaders = element.querySelector('[data-testid="nav-medal"]')!;

    expect(leaders.getAttribute('role')).toBe('link');
    expect(leaders.getAttribute('aria-disabled')).toBe('true');
    expect(leaders.hasAttribute('href')).toBe(false);
  });

  it.each([
    ['/battles/wild', '/battles'],
    ['/battle?mode=wild', '/battles'],
    ['/battle?mode=arcade', '/arcade'],
    ['/minigames', '/battles'],
  ])('at %s marks %s', async (url, marked) => {
    const { element } = await setup(null, true, ASH_SESSION, url);
    expect(
      [...element.querySelectorAll('[aria-current]')].map((link) => link.getAttribute('href')),
    ).toEqual([marked]);
  });

  it('logs out', async () => {
    const { element, http } = await setup();
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    element.querySelector<HTMLButtonElement>('[data-testid="log-out"]')!.click();

    http.expectOne(`${AUTH_URL}/logout`).flush(null, { status: 204, statusText: 'No Content' });
  });

  it('shows the admin panel at the end of the system group, with its tag, to an admin', async () => {
    const { element, links } = await setup(null, true, OAK_ADMIN_SESSION);

    expect(links().slice(-2)).toEqual([
      ['Settings', '/settings'],
      ['Administration', '/admin'],
    ]);
    expect(element.querySelector('.pg-tag')?.textContent?.trim()).toBe('Admin');
  });

  it('offers a tester the panel too, without the tag', async () => {
    const { element, links } = await setup(null, true, {
      ...OAK_ADMIN_SESSION,
      user: { ...OAK_ADMIN_SESSION.user, role: 'TESTER' },
    });

    expect(links().at(-1)).toEqual(['Administration', '/admin']);
    expect(element.querySelector('.pg-tag')).toBeNull();
  });

  it('does not offer the admin panel to a plain trainer', async () => {
    const { links } = await setup();

    expect(links().some(([, href]) => href === '/admin')).toBe(false);
  });
});
