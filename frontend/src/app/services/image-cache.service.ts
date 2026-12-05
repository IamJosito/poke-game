import { Injectable } from '@angular/core';

export const SERVICE_WORKER_URL = '/sw.js';

/** Time given to a new service worker to take over the page */
export const TAKEOVER_TIMEOUT_MS = 2000;

/** Installs the service worker that keeps the images between visits. Browser only. */
@Injectable({ providedIn: 'root' })
export class ImageCacheService {
  private installed?: Promise<void>;

  /** Resolves once images can be requested through the cache, or when there is none */
  ready(): Promise<void> {
    return (this.installed ??= this.install());
  }

  private async install(): Promise<void> {
    // Missing on insecure origins and in some private windows
    const container = navigator.serviceWorker;
    if (!container) {
      return;
    }
    try {
      const registration = await container.register(SERVICE_WORKER_URL);
      // An active worker that does not control the page means a forced reload
      if (container.controller || registration.active) {
        return;
      }
      await new Promise<void>((resolve) => {
        const timeout = setTimeout(resolve, TAKEOVER_TIMEOUT_MS);
        container.addEventListener(
          'controllerchange',
          () => {
            clearTimeout(timeout);
            resolve();
          },
          { once: true },
        );
      });
    } catch {
      // Without the cache the images are simply downloaded again next time
    }
  }
}
