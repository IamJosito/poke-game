import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import en from '../i18n/en.json';
import es from '../i18n/es.json';
import { TRANSLATION_LOADERS } from '../i18n/translations';
import { ASH_SESSION, storeSession } from '../testing/session';
import { LANGUAGE_STORAGE_KEY, LanguageService } from './language.service';
import { SessionStorageService } from './session-storage.service';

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

  it('starts in English when nothing was chosen, whatever the language of the browser', () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('es-ES');
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'fr');

    expect(setup().language()).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });

  it('starts with the language of the account, over the one of this browser', async () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'en');
    storeSession({ ...ASH_SESSION, user: { ...ASH_SESSION.user, language: 'es' } });
    const service = setup();
    await service.ready();

    expect(service.language()).toBe('es');
    expect(service.translate('common.retry')).toBe(es.common.retry);
  });

  it('follows the language of the account when logging in', () => {
    const service = setup();
    const session = TestBed.inject(SessionStorageService);

    session.save({ ...ASH_SESSION, user: { ...ASH_SESSION.user, language: null } });
    TestBed.tick();
    expect(service.language()).toBe('en');

    session.save({ ...ASH_SESSION, user: { ...ASH_SESSION.user, language: 'es' } });
    TestBed.tick();
    expect(service.language()).toBe('es');
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('es');
  });

  it('remembers the chosen language', () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'es');
    const service = setup();
    expect(service.language()).toBe('es');

    service.use('en');

    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });

  it('translates filling the placeholders', async () => {
    const service = setup();
    const texts = () => [
      service.translate('captcha.title', { name: 'Pikachu' }),
      service.translate('captcha.title'),
      service.translate('missing.key' as never),
    ];

    expect(texts()).toMatchSnapshot('en');
    service.use('es');
    await service.ready();
    expect(texts()).toMatchSnapshot('es');
  });

  it('downloads the Spanish texts once and shows English until they arrive', async () => {
    const load = vi.spyOn(TRANSLATION_LOADERS, 'es');
    const service = setup();

    service.use('es');
    expect(service.translate('common.retry')).toBe('Retry');
    await service.ready();
    expect(service.translate('common.retry')).toBe(es.common.retry);
    service.use('en');
    service.use('es');

    expect(load).toHaveBeenCalledTimes(1);
  });

  it('stays in English when the Spanish texts cannot be downloaded', async () => {
    vi.spyOn(TRANSLATION_LOADERS, 'es').mockRejectedValue(new Error('offline'));
    const service = setup();

    service.use('es');
    await service.ready();

    expect(service.language()).toBe('es');
    expect(service.translate('common.retry')).toBe('Retry');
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
