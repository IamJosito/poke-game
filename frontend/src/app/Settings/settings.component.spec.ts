import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SOUND_SETTINGS_KEY, SoundService } from '../sound/sound.service';
import { MotionStore } from '../store/motion.store';
import { artistCredits } from '../Trainer/catalog/catalog';
import { snapshotHtml } from '../testing/html';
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

  it('credits every sprite artist and leaves the language to the title bar', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(SettingsComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    await open(fixture, 'credits');

    expect([...element.querySelectorAll('summary strong')].map((s) => s.textContent)).toEqual(
      artistCredits().map(({ artist }) => artist),
    );
    expect(element.querySelector('main app-language-selector')).toBeNull();
    expect(element.querySelectorAll('app-language-selector')).toHaveLength(1);
    // What the bottom bar held: the code, the author, the version and the patch notes
    expect(
      [...element.querySelectorAll('[data-project] a')].map((link) => link.getAttribute('href')),
    ).toEqual([
      'https://github.com/IamJosito/poke-game',
      'https://github.com/IamJosito',
      'https://www.instagram.com/i.am.josito/',
    ]);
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
    expect(headings()).toEqual(['Visual', 'Theme']);
    expect(snapshotHtml(element)).toMatchSnapshot();

    await open(fixture, 'sound');
    expect(headings()).toEqual(['Sound']);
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
    const input = (name: string) => element.querySelector<HTMLInputElement>(`[data-${name}]`)!;
    // Switches that a screen reader announces as on or off
    expect([input('effects').getAttribute('role'), input('music').getAttribute('role')]).toEqual([
      'switch',
      'switch',
    ]);
    expect([input('effects').checked, input('music').checked, input('volume').value]).toEqual([
      true,
      true,
      '60',
    ]);

    input('effects').click();
    input('music').click();
    input('volume').value = '25';
    input('volume').dispatchEvent(new Event('change'));
    await fixture.whenStable();

    expect(sound.settings()).toEqual({ muted: false, effects: false, music: false, volume: 0.25 });
    expect(JSON.parse(localStorage.getItem(SOUND_SETTINGS_KEY)!).volume).toBe(0.25);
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
    const account = fixture.nativeElement.querySelector('[data-testid="account-settings"]');

    expect(
      [...account.querySelectorAll('h2, h3')].map((h: Element) => h.textContent?.trim()),
    ).toEqual(['Account', 'Change password', 'Change email']);
    expect(snapshotHtml(account)).toMatchSnapshot();
  });
});
