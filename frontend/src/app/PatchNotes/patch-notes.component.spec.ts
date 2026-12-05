import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { snapshotHtml } from '../testing/html';
import { APP_VERSION } from '../version';
import { PatchNotesComponent } from './patch-notes.component';
import { RELEASES } from './releases';

describe('PatchNotesComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup() {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(PatchNotesComponent);
    await fixture.whenStable();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  it('has notes for the current version of the app', () => {
    expect(RELEASES[0].version).toBe(APP_VERSION);
  });

  it('lists what each version brought', async () => {
    const { element } = await setup();

    expect(element.querySelectorAll('article')).toHaveLength(RELEASES.length);
    expect(element.querySelector('a[href="/"]')).not.toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('is translated with the rest of the app', async () => {
    const { fixture, element } = await setup();

    element.querySelector<HTMLButtonElement>('button[lang="es"]')!.click();
    await fixture.whenStable();

    expect(element.querySelector('h1')?.textContent?.trim()).toBe('Notas del parche');
    expect(element.querySelector('h3')?.textContent?.trim()).toBe('Modo historia');
  });
});
