import { accessNavigation } from '../../testing/access';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AUTH_URL } from '../../services/auth.service';
import { AuthStore } from '../../store/auth.store';
import { ReputationStore } from '../../store/reputation.store';
import { SoundService } from '../../sound/sound.service';
import { snapshotHtml } from '../../testing/html';
import { ASH_SESSION, OAK_ADMIN_SESSION, storeSession } from '../../testing/session';
import { MoreSheetComponent } from './more-sheet';

describe('MoreSheetComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  async function setup(session: typeof ASH_SESSION | null = ASH_SESSION) {
    storeSession(session);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    const fixture = TestBed.createComponent(MoreSheetComponent);
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const find = (selector: string) => element.querySelector<HTMLElement>(selector);
    return { fixture, element, find, closed, http: TestBed.inject(HttpTestingController) };
  }

  it('offers the card, the reputation and the settings to a trainer, with their level', async () => {
    const { fixture, element, find } = await setup();
    TestBed.inject(ReputationStore).receive({ level: 3, points: 47, next: 120 });
    await fixture.whenStable();

    expect(
      [...element.querySelectorAll('a.pg-li')].map((link) => link.getAttribute('href')),
    ).toEqual(['/card', '/reputation', '/settings']);
    expect(find('.pg-mut')?.textContent?.trim()).toBe('Trainer · Lv. 3');
    expect(find('[data-testid="more-admin"]')).toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('adds the admin panel for an admin, and leaves the reputation out for a guest', async () => {
    const admin = await setup(OAK_ADMIN_SESSION);
    expect(admin.find('[data-testid="more-admin"]')?.getAttribute('href')).toBe('/admin');
    TestBed.resetTestingModule();

    const guest = await setup(null);
    expect(guest.find('[data-testid="more-reputation"]')).toBeNull();
    expect(guest.find('.pg-mut')?.textContent?.trim()).toBe('No account');
    expect(guest.find('[data-testid="more-log-out"]')).toBeNull();
  });

  it('closes with the cross, a click outside, Escape or a link', async () => {
    const { element, find, closed } = await setup();

    find('header button')!.click();
    find('dialog')!.click();
    const cancel = new Event('cancel', { cancelable: true });
    find('dialog')!.dispatchEvent(cancel);
    find('[data-testid="more-settings"]')!.click();

    expect(cancel.defaultPrevented).toBe(true);
    expect(closed).toHaveBeenCalledTimes(4);
    element.querySelector('.pg-li')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  it('mutes the sound and logs in or out', async () => {
    const { fixture, find, closed, http } = await setup();
    const sound = TestBed.inject(SoundService);

    find('button.pg-li')!.click();
    await fixture.whenStable();
    expect(sound.settings().muted).toBe(true);

    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    find('[data-testid="more-log-out"]')!.click();
    http.expectOne(`${AUTH_URL}/logout`).flush(null, { status: 204, statusText: 'No Content' });
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('asks a guest to log in', async () => {
    const { find, closed } = await setup(null);

    const navigate = accessNavigation();
    find('[data-testid="more-log-in"]')!.click();

    expect(navigate).toHaveBeenLastCalledWith('/login');
    expect(closed).toHaveBeenCalledTimes(1);
  });
});
