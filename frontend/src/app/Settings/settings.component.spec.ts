import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { artistCredits } from '../Trainer/catalog/catalog';
import { snapshotHtml } from '../testing/html';
import { SettingsComponent } from './settings.component';

describe('SettingsComponent', () => {
  afterEach(() => localStorage.clear());

  it('offers the language and credits every sprite artist', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(SettingsComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    expect([...element.querySelectorAll('summary strong')].map((s) => s.textContent)).toEqual(
      artistCredits().map(({ artist }) => artist),
    );
    expect(element.querySelector('main app-language-selector')).not.toBeNull();
    // The list of sprites of each artist is too long for the snapshot
    element.querySelectorAll('details p').forEach((names) => names.replaceChildren('…'));
    expect(snapshotHtml(element)).toMatchSnapshot();
  });
});
