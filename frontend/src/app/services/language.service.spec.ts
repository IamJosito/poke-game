import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import en from '../i18n/en.json';
import es from '../i18n/es.json';
import { LANGUAGE_STORAGE_KEY, LanguageService } from './language.service';

/** `section.key: placeholders` of every text */
function shape(translations: Record<string, Record<string, string>>): string[] {
  return Object.entries(translations).flatMap(([section, texts]) =>
    Object.entries(texts).map(
      ([key, text]) => `${section}.${key}: ${(text.match(/\{\w+\}/g) ?? []).sort().join()}`,
    ),
  );
}

describe('LanguageService', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  function setup(platform = 'browser') {
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: platform }] });
    return TestBed.inject(LanguageService);
  }

  it('has the same texts and placeholders in every language', () => {
    expect(shape(es)).toEqual(shape(en));
    expect(shape(en)).toMatchSnapshot();
  });

  it.each([
    ['es-ES', 'es'],
    ['en-GB', 'en'],
    ['fr-FR', 'en'],
  ])('starts with the language of the browser: %s', (browser, expected) => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue(browser);

    expect(setup().language()).toBe(expected);
    expect(document.documentElement.lang).toBe(expected);
  });

  it('remembers the chosen language', () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'es');
    const service = setup();
    expect(service.language()).toBe('es');

    service.use('en');

    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });

  it('translates filling the placeholders', () => {
    const service = setup();
    const texts = () => [
      service.translate('captcha.title', { name: 'Pikachu' }),
      service.translate('captcha.title'),
      service.translate('missing.key' as never),
    ];

    expect(texts()).toMatchSnapshot('en');
    service.use('es');
    expect(texts()).toMatchSnapshot('es');
  });

  it('uses English and leaves localStorage alone on the server', () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'es');
    const service = setup('server');
    expect(service.language()).toBe('en');

    localStorage.clear();
    service.use('es');

    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBeNull();
  });
});
