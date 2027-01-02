import { TranslationKey } from '../i18n/translations';
import { LanguageService } from '../services/language.service';

export type UpgradeText = {
  name: string;
  /** What there is without it; null for what only the shop has */
  today: string | null;
  with: string;
  /** The title once it is got, which in Spanish agrees with the name */
  unlocked: string;
  /** What is said once it is got */
  done: string;
  /** What else to know before buying it */
  note: string | null;
};

export function upgradeIcon(id: string): string {
  return `/assets/ui/shiny-shop/${id}.png`;
}

export function upgradeText(language: LanguageService, id: string): UpgradeText {
  const text = (section: string) => language.translate(`${section}.${id}` as TranslationKey);
  // Not every upgrade has something today or something to note
  const optional = (section: string) => {
    const found = text(section);
    return found === `${section}.${id}` ? null : found;
  };
  return {
    name: text('shinyNames'),
    today: optional('shinyToday'),
    with: text('shinyWith'),
    unlocked: text('shinyUnlocked'),
    done: text('shinyDone'),
    note: optional('shinyNotes'),
  };
}

export function tokensText(language: LanguageService, count: number): string {
  return language.translate(count === 1 ? 'shinyShop.tokenOne' : 'shinyShop.tokenMany', { count });
}
