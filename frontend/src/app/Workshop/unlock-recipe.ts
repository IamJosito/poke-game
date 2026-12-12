import type { TranslationKey } from '../i18n/translations';
import type { LanguageService } from '../services/language.service';
import type { ToastService } from '../shared/Toast/toast.service';
import type { UnlockOutcome } from '../store/workshop.store';
import { ballName } from './workshop-items';

const ERRORS: Record<Exclude<UnlockOutcome, 'unlocked'>, TranslationKey> = {
  already: 'workshop.alreadyUnlocked',
  none: 'workshop.noRecipeItem',
  failed: 'workshop.unlockFailed',
};

/** Says how using a recipe went, from the Workshop or from the bag */
export function reportUnlock(
  outcome: UnlockOutcome,
  ball: string,
  toasts: ToastService,
  language: LanguageService,
): void {
  if (outcome === 'unlocked') {
    toasts.success(language.translate('workshop.unlocked', { name: ballName(ball, language) }));
  } else {
    toasts.error(language.translate(ERRORS[outcome]));
  }
}
