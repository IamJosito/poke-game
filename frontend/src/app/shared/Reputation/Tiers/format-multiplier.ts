import { Language } from '../../../i18n/translations';

/** A multiplier that comes in tenths: 25 is "2,5" in Spanish and "2.5" in English */
export function formatMultiplier(tenths: number, language: Language): string {
  return (tenths / 10).toLocaleString(language);
}
