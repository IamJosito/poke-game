import { InjectionToken } from '@angular/core';
import { loadBreeding } from '../../catalog/breeding';

/** How the breeding data are downloaded, so a test can make it fail */
export const BREEDING_LOADER = new InjectionToken('BREEDING_LOADER', {
  providedIn: 'root',
  factory: () => loadBreeding,
});
