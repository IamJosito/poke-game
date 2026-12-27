import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AUTH_URL } from '../services/auth.service';
import { LanguageService } from '../services/language.service';
import { SOUND_SETTINGS_KEY, SoundService } from '../sound/sound.service';
import { TRAINER_URL } from '../services/trainer.service';
import { ToastService } from '../shared/Toast/toast.service';
import { MotionStore } from '../store/motion.store';
import { artistCredits } from '../Trainer/catalog/artist-credits';
import { snapshotHtml } from '../testing/html';
import { settle } from '../testing/inventory';
import { storeSession } from '../testing/session';
import { SettingsComponent } from './settings.component';

async function open(fixture: ComponentFixture<SettingsComponent>, section: string) {
  (fixture.nativeElement as HTMLElement)
    .querySelector<HTMLButtonElement>(`[data-section="${section}"]`)!
    .click();
  await fixture.whenStable();
}

describe('SettingsComponent', () => {
  afterEach(() => localStorage.clear());

  it('credits every sprite artist and links the code, Instagram and the patch notes', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(SettingsComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    await open(fixture, 'credits');

    expect([...element.querySelectorAll('summary b')].map((s) => s.textContent)).toEqual(
      artistCredits().map(({ artist }) => artist),
    );
    expect(element.querySelector('main app-language-selector')).toBeNull();
    expect(element.querySelectorAll('app-language-selector')).toHaveLength(1);
    // What the bottom bar held: the code, the author, the version and the patch notes
    expect(
      [...element.querySelectorAll('[data-project] a')].map((link) => link.getAttribute('href')),
    ).toEqual(['https://github.com/IamJosito/poke-game', 'https://www.instagram.com/i.am.josito/']);
    expect(element.querySelector('[data-version]')?.textContent).toMatch(/v\d+\.\d+\.\d+/);
    expect(element.querySelector('[data-testid="patch-notes-button"]')).not.toBeNull();
    // The list of sprites of each artist is too long for the snapshot
    element.querySelectorAll('details p').forEach((names) => names.replaceChildren('…'));
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('shows one section at a time, the visual one first', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(SettingsComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const headings = () => [...element.querySelectorAll('h2')].map((h) => h.textContent?.trim());
    // The language is for phones, where the title bar has no switch
    expect(headings()).toEqual(['Animations', 'Theme', 'Language']);
    expect(element.querySelector('[data-section="account"]')).toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();

    await open(fixture, 'sound');
    expect(headings()).toEqual(['Sound', 'Music and sound style']);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('chooses how much the app moves', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(SettingsComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    element.querySelector<HTMLButtonElement>('[data-segment="reduced"]')!.click();
    await fixture.whenStable();

    expect(TestBed.inject(MotionStore).level()).toBe('reduced');
    expect(document.documentElement.getAttribute('data-motion')).toBe('reduced');
    expect(element.textContent).toContain('Now: reduced.');
  });

  it('turns the effects and the music on and off, and sets the volume', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(SettingsComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const sound = TestBed.inject(SoundService);
    await open(fixture, 'sound');
    const toggle = (name: string) =>
      element.querySelector<HTMLButtonElement>(`[data-switch="${name}"]`)!;
    const volume = element.querySelector<HTMLInputElement>('[data-volume]')!;
    // Switches that a screen reader announces as on or off
    expect([toggle('effects').role, toggle('music').role]).toEqual(['switch', 'switch']);
    expect([toggle('effects').ariaChecked, toggle('music').ariaChecked, volume.value]).toEqual([
      'true',
      'true',
      '60',
    ]);

    toggle('effects').click();
    toggle('music').click();
    volume.value = '25';
    volume.dispatchEvent(new Event('input'));
    volume.dispatchEvent(new Event('change'));
    await fixture.whenStable();

    expect([toggle('effects').ariaChecked, toggle('music').ariaChecked]).toEqual([
      'false',
      'false',
    ]);
    expect(element.textContent).toContain('25 %');
    expect(sound.settings()).toEqual({ muted: false, effects: false, music: false, volume: 0.25 });
    expect(JSON.parse(localStorage.getItem(SOUND_SETTINGS_KEY)!).volume).toBe(0.25);
  });

  it('hides when the trainer was last online, which stays in the account', async () => {
    storeSession();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const failed = vi.spyOn(TestBed.inject(ToastService), 'error');
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SettingsComponent);
    await fixture.whenStable();
    await open(fixture, 'account');
    const toggle = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '[data-last-seen]',
    )!;
    // A session of before does not say it
    expect(toggle.ariaChecked).toBe('true');

    toggle.click();
    const off = http.expectOne(TRAINER_URL);
    expect(off.request.body).toEqual({ showLastSeen: false });
    off.flush({ id: 1, username: 'ash', showLastSeen: false });
    await settle();
    await fixture.whenStable();
    expect(toggle.ariaChecked).toBe('false');
    expect(failed).not.toHaveBeenCalled();

    toggle.click();
    const on = http.expectOne(TRAINER_URL);
    expect(on.request.body).toEqual({ showLastSeen: true });
    on.flush(null, { status: 500, statusText: 'Error' });
    await settle();
    await fixture.whenStable();
    expect(toggle.ariaChecked).toBe('false');
    expect(failed).toHaveBeenCalledTimes(1);
  });

  it('lets only a logged in trainer change the password and the email', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const guest = TestBed.createComponent(SettingsComponent);
    await guest.whenStable();
    expect(guest.nativeElement.querySelector('app-account-settings')).toBeNull();
    guest.destroy();

    storeSession();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(SettingsComponent);
    await fixture.whenStable();
    await open(fixture, 'account');
    const account = fixture.nativeElement.querySelector('[data-testid="account-settings"]');

    expect([...account.querySelectorAll('h2')].map((h: Element) => h.textContent?.trim())).toEqual([
      'Privacy',
      'Change password',
      'Change email',
    ]);
    expect(account.querySelector('[data-testid="account-user"]').textContent.trim()).toBe('ash');
    expect(snapshotHtml(account)).toMatchSnapshot();

    account.querySelector('[data-log-out]').click();
    await fixture.whenStable();

    TestBed.inject(HttpTestingController)
      .expectOne(`${AUTH_URL}/logout`)
      .flush(null, { status: 204, statusText: 'No Content' });
    await settle();
    await fixture.whenStable();
    // The section is gone with the session
    expect(fixture.nativeElement.querySelector('[data-section="account"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-motion-level]')).not.toBeNull();
  });

  it('changes the language from its own card', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(SettingsComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    element.querySelector<HTMLButtonElement>('[data-language] [data-segment="es"]')!.click();
    await fixture.whenStable();

    expect(TestBed.inject(LanguageService).language()).toBe('es');
  });
});
