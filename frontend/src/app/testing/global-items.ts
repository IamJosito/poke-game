import { HttpTestingController } from '@angular/common/http/testing';
import { GLOBAL_ITEM_IDS, GlobalItemId, GlobalItems } from '../models/global-item.model';
import { GLOBAL_ITEMS_URL } from '../services/global-item.service';
import { settle } from './inventory';

/** The three global items, those of `owned` had and enabled unless in `disabled` */
export function globalItemsOf(
  owned: readonly GlobalItemId[] = [],
  disabled: readonly GlobalItemId[] = [],
): GlobalItems {
  return {
    items: GLOBAL_ITEM_IDS.map((id) => ({
      id,
      owned: owned.includes(id),
      enabled: owned.includes(id) && !disabled.includes(id),
    })),
  };
}

/** Answers the requests for the global items there are, if any */
export async function flushGlobalItems(
  http: HttpTestingController,
  items: GlobalItems = globalItemsOf(),
): Promise<void> {
  await settle();
  http.match(GLOBAL_ITEMS_URL).forEach((request) => request.flush(items));
  await settle();
}
