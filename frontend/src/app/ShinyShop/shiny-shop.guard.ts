import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SessionStorageService } from '../services/session-storage.service';
import { ShinyShopStore } from '../store/shiny-shop.store';

/** The shiny token shop only opens by its address when its door in the Shop would be there */
export const shinyShopGuard: CanActivateFn = async () => {
  const shop = inject(Router).parseUrl('/shop');
  if (inject(SessionStorageService).token() === null) {
    return shop;
  }
  const store = inject(ShinyShopStore);
  await store.load();
  return store.open() || shop;
};
