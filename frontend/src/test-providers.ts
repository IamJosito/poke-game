import { Provider } from '@angular/core';
import en from './app/i18n/en.json';
import startupEnglish from './app/i18n/startup.en.json';
import { INITIAL_TRANSLATIONS } from './app/i18n/translations';

/** Every test starts with all the English texts, as the app has them once it has loaded */
const providers: Provider[] = [
  { provide: INITIAL_TRANSLATIONS, useValue: { en: { ...startupEnglish, ...en } } },
];

export default providers;
