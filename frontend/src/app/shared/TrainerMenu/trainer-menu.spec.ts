import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AUTH_URL } from '../../services/auth.service';
import { snapshotHtml } from '../../testing/html';
import { ASH_SESSION, storeSession } from '../../testing/session';
import { logOutFromTrainerMenu } from '../../testing/trainer-menu';
import { ScreenComponent } from '../Screen/screen.component';
import { TrainerMenuComponent } from './trainer-menu';

describe('TrainerMenuComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [TrainerMenuComponent],
      providers: [
        provideRouter([{ path: 'settings', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    // The trainer card is a deferred block
    await TestBed.compileComponents();
  });

  async function setup(trainerSprite: string | null = null) {
    storeSession({ ...ASH_SESSION, user: { ...ASH_SESSION.user, trainerSprite } });
    const fixture = TestBed.createComponent(TrainerMenuComponent);
    // Focus only moves to elements of the document
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const toggle = () => element.querySelector<HTMLButtonElement>(':scope > button')!;
    const menu = () => element.querySelector('nav');
    const press = async (target: HTMLElement) => {
      target.click();
      await fixture.whenStable();
    };
    return { fixture, element, toggle, menu, press, http: TestBed.inject(HttpTestingController) };
  }

  it('shows the face of the trainer and, once pressed, their options', async () => {
    const { element, toggle, menu, press } = await setup('lyra');

    expect(menu()).toBeNull();
    expect(element.querySelector('img')?.getAttribute('src')).toBe('/assets/trainers/lyra.png');

    await press(toggle());

    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    expect([...menu()!.querySelectorAll('a, button')].map((o) => o.textContent!.trim())).toEqual([
      'Trainer card',
      'Settings',
      'Log out',
    ]);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('closes with a second press, Escape, a click outside or a chosen option', async () => {
    const { fixture, toggle, menu, press } = await setup();
    const escape = async () => {
      toggle().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await fixture.whenStable();
    };

    await press(toggle());
    await press(toggle());
    expect(menu()).toBeNull();

    await press(toggle());
    await escape();
    expect(menu()).toBeNull();
    // Escape does nothing while it is closed
    await escape();

    await press(toggle());
    await press(menu()!.querySelector('p')!);
    expect(menu()).not.toBeNull();
    await press(document.body);
    expect(menu()).toBeNull();

    await press(toggle());
    await press(menu()!.querySelector<HTMLAnchorElement>('a[href="/settings"]')!);
    expect(menu()).toBeNull();
  });

  it('opens the trainer card over the screen and closes it again', async () => {
    const { element, toggle, menu, press } = await setup();
    const dialog = () => element.querySelector('app-trainer-card dialog');

    await press(toggle());
    // The card keeps requesting its data, so the app is not stable while it is open
    menu()!.querySelector<HTMLButtonElement>('[data-testid="open-card"]')!.click();
    await vi.waitFor(() => expect(dialog()).not.toBeNull());
    expect(menu()).toBeNull();

    element.querySelector<HTMLButtonElement>('[data-testid="close-card"]')!.click();
    TestBed.tick();
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(toggle());
  });

  it('logs the trainer out', async () => {
    const { element, http } = await setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    logOutFromTrainerMenu(element);
    http.expectOne(`${AUTH_URL}/logout`).flush(null, { status: 204, statusText: 'No Content' });

    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/login'));
  });

  it('is only part of the screens of logged in users', async () => {
    const fixture = TestBed.createComponent(ScreenComponent);
    fixture.componentRef.setInput('heading', 'Anywhere');
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).querySelector('app-trainer-menu')).toBeNull();
  });
});
