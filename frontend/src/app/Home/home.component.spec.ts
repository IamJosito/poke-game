import { snapshotHtml } from '../testing/html';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AUTH_URL } from '../services/auth.service';
import { storeSession } from '../testing/session';
import { AuthStore } from '../store/auth.store';
import { APP_VERSION } from '../version';
import { logOutFromSidebar } from '../testing/sidebar';
import { HomeComponent } from './home.component';
import { LanguageService } from '../services/language.service';

describe('HomeComponent', () => {
  afterEach(() => localStorage.clear());

  /** The page without the version number, so the snapshots survive every release */
  const snapshot = (element: HTMLElement) => snapshotHtml(element).replaceAll(APP_VERSION, 'x.y.z');

  async function setup() {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(HomeComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const links = () => [...element.querySelectorAll('main a')].map((a) => a.getAttribute('href'));
    return { fixture, element, links, http: TestBed.inject(HttpTestingController) };
  }

  it('lets guests play and invites them to log in or sign up', async () => {
    const { element, links } = await setup();
    const authStore = TestBed.inject(AuthStore);

    expect(links()).toEqual(['/minigames', '/arcade', '/idle', '/training']);
    expect(element.querySelector('a[href="/idle"] img')!.getAttribute('src')).toBe(
      'assets/apricorn/red-apricorn-no-bg.gif',
    );
    expect(snapshot(element)).toMatchSnapshot();

    element.querySelector<HTMLButtonElement>('main .game-button')!.click();
    expect(authStore.dialog()).toBe('login');
    element.querySelector<HTMLButtonElement>('main .screen-action')!.click();
    expect(authStore.dialog()).toBe('register');
  });

  it('greets a logged in user and lets them log out', async () => {
    storeSession();
    const { fixture, element, links, http } = await setup();
    http.expectOne(`${AUTH_URL}/me`).flush({ id: 1, username: 'ash' });

    expect(links()).toEqual(['/minigames', '/arcade', '/idle', '/training']);
    expect(snapshot(element)).toMatchSnapshot();

    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    logOutFromSidebar(element);
    http.expectOne(`${AUTH_URL}/logout`).flush(null, { status: 204, statusText: 'No Content' });
    await vi.waitFor(() => expect(element.querySelector('main .game-button')).not.toBeNull());
    expect(links()).toEqual(['/minigames', '/arcade', '/idle', '/training']);
    await fixture.whenStable();
  });

  it('translates the whole page when the language changes', async () => {
    const { fixture, element } = await setup();

    element.querySelector<HTMLButtonElement>('button[lang="es"]')!.click();
    await TestBed.inject(LanguageService).ready();
    await fixture.whenStable();

    expect(element.querySelector('h1')?.textContent?.trim()).toBe('Menú principal');
    expect(snapshot(element)).toMatchSnapshot();
  });
});
