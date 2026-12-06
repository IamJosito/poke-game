import { inject, Injector } from '@angular/core';

/**
 * Loads a page that uses PrimeNG together with its theme. The home page uses none of its
 * components, so PrimeNG and its theme stay out of the initial bundle. Called from the
 * `loadComponent` of a route, which runs in an injection context.
 */
export function withTheme<T>(page: Promise<T>): Promise<T> {
  const injector = inject(Injector);
  const theme = import('./prime-ng').then(({ applyTheme }) => applyTheme(injector));
  return Promise.all([page, theme]).then(([loaded]) => loaded);
}
