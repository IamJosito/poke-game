import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { TranslationKey } from '../i18n/translations';
import { AdminBatchResult } from '../models/admin.model';
import { Pokemon } from '../models/pokemon.model';
import { LanguageService } from '../services/language.service';
import { resourceView } from '../shared/resources/resource-view';
import { AuthStore } from '../store/auth.store';
import { CaptureStore } from '../store/capture.store';
import { HeldItemStore } from '../store/held-item.store';
import { InventoryStore } from '../store/inventory.store';
import { WalletStore } from '../store/wallet.store';
import { WorkshopStore } from '../store/workshop.store';

/** What changed on the own account shows at once in the rest of the app */
export function injectReloadOwnAccount(): () => void {
  const wallet = inject(WalletStore);
  const inventory = inject(InventoryStore);
  const heldItems = inject(HeldItemStore);
  const auth = inject(AuthStore);
  const captures = inject(CaptureStore);
  const workshop = inject(WorkshopStore);
  return () => {
    void wallet.load();
    void inventory.load();
    void heldItems.load();
    void auth.refresh();
    captures.reload();
    void workshop.load();
  };
}

/** The lines of a batch that did not go through whole, as `name applied/asked` */
function shortList(
  result: AdminBatchResult,
  language: LanguageService,
  pokemons: readonly Pokemon[],
): string {
  return result.resources
    .filter(({ applied, quantity }) => applied < quantity)
    .map((line) => {
      const view = resourceView(line, language, pokemons);
      const shiny = view?.shiny ? ' ✨' : '';
      return `${view?.name}${shiny} ${line.applied}/${line.quantity}`;
    })
    .join(', ');
}

/** What to say after a batch: [message], what did not go through whole and what came without its item */
export function batchMessage(
  message: string,
  result: AdminBatchResult,
  language: LanguageService,
  pokemons: readonly Pokemon[],
): string {
  const short = shortList(result, language, pokemons);
  const skipped = result.resources
    .filter(({ heldItemSkipped }) => heldItemSkipped)
    .map((line) => resourceView(line, language, pokemons)?.name)
    .join(', ');
  return [
    message,
    ...(short ? [language.translate('adminResources.batchShort', { list: short })] : []),
    ...(skipped ? [language.translate('adminResources.batchSkipped', { list: skipped })] : []),
  ].join('. ');
}

const SET_ERRORS: Record<string, TranslationKey> = {
  EMPTY_NAME: 'adminSets.emptyName',
  INVALID_RESOURCE: 'adminSets.invalidResource',
  INVALID_ICON: 'adminSets.invalidIcon',
  SET_NOT_FOUND: 'adminSets.notFound',
  ICON_UNAVAILABLE: 'adminSets.iconUnavailable',
  INVALID_LIMIT: 'adminSets.invalidLimit',
  NO_USES: 'testerSets.noUses',
};

/** Why the API refused something about a set */
export function setErrorKey(error: unknown): TranslationKey {
  const code =
    error instanceof HttpErrorResponse ? (error.error as { code?: string } | null)?.code : null;
  return SET_ERRORS[code ?? ''] ?? 'adminSets.failed';
}
