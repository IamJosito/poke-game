import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SOUND_SETTINGS_KEY, SoundService } from '../sound/sound.service';
import { artistCredits } from '../Trainer/catalog/catalog';
import { snapshotHtml } from '../testing/html';
import { SettingsComponent } from './settings.component';

describe('SettingsComponent', () => {
  afterEach(() => localStorage.clear());

  it('credits every sprite artist and leaves the language to the title bar', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(SettingsComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    expect([...element.querySelectorAll('summary strong')].map((s) => s.textContent)).toEqual(
      artistCredits().map(({ artist }) => artist),
    );
    expect(element.querySelector('main app-language-selector')).toBeNull();
    expect(element.querySelectorAll('app-language-selector')).toHaveLength(1);
    // The list of sprites of each artist is too long for the snapshot
    element.querySelectorAll('details p').forEach((names) => names.replaceChildren('…'));
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('turns the effects and the music on and off, and sets the volume', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(SettingsComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const sound = TestBed.inject(SoundService);
    const input = (name: string) => element.querySelector<HTMLInputElement>(`[data-${name}]`)!;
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
});
