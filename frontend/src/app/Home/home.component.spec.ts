import { snapshotHtml } from '../testing/html';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AUTH_URL } from '../services/auth.service';
import { storeSession } from '../testing/session';
import { APP_VERSION } from '../version';
import { logOutFromTrainerMenu } from '../testing/trainer-menu';
import { HomeComponent } from './home.component';

describe('HomeComponent', () => {
  afterEach(() => localStorage.clear());

  /** The page without the version number, so the snapshots survive every release */
  const snapshot = (element: HTMLElement) => snapshotHtml(element).replace(APP_VERSION, 'x.y.z');

  async function setup() {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(HomeComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const links = () => [...element.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    return { fixture, element, links, http: TestBed.inject(HttpTestingController) };
  }

  it('invites guests to log in or sign up', async () => {
    const { element, links } = await setup();

    expect(links()).toEqual(['/login', '/register', '/patch-notes']);
    expect(element.querySelector('[data-version]')!.textContent).toContain(APP_VERSION);
    expect(snapshot(element)).toMatchSnapshot();
  });

  it('greets a logged in user and lets them log out', async () => {
    storeSession();
    const { fixture, element, links, http } = await setup();
    http.expectOne(`${AUTH_URL}/me`).flush({ id: 1, username: 'ash' });

    expect(links()).toEqual(['/pokedex', '/box', '/minigames', '/arcade', '/patch-notes']);
    expect(snapshot(element)).toMatchSnapshot();

    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    logOutFromTrainerMenu(element);
    http.expectOne(`${AUTH_URL}/logout`).flush(null, { status: 204, statusText: 'No Content' });
    await vi.waitFor(() => expect(links()).toEqual(['/login', '/register', '/patch-notes']));
    await fixture.whenStable();
  });

  it('translates the whole page when the language changes', async () => {
    const { fixture, element } = await setup();

    element.querySelector<HTMLButtonElement>('button[lang="es"]')!.click();
    await fixture.whenStable();

    expect(element.querySelector('h1')?.textContent?.trim()).toBe('Menú principal');
    expect(snapshot(element)).toMatchSnapshot();
  });
});
