import { TestBed } from '@angular/core/testing';
import { LanguageService } from '../../services/language.service';
import { snapshotHtml } from '../../testing/html';
import { LanguageSelectorComponent } from './language-selector';

describe('LanguageSelectorComponent', () => {
  afterEach(() => localStorage.clear());

  it('marks the current language and switches to the clicked one', async () => {
    const fixture = TestBed.createComponent(LanguageSelectorComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const pressed = () =>
      [...element.querySelectorAll('button')].map((b) => b.getAttribute('aria-pressed'));
    expect(pressed()).toEqual(['false', 'true']);
    expect(snapshotHtml(element)).toMatchSnapshot('English');

    element.querySelector<HTMLButtonElement>('button[lang="es"]')!.click();
    await fixture.whenStable();

    expect(TestBed.inject(LanguageService).language()).toBe('es');
    expect(pressed()).toEqual(['true', 'false']);
    expect(snapshotHtml(element)).toMatchSnapshot('Spanish');
  });
});
