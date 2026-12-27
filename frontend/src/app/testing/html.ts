import { SPECIES_COUNT } from '../catalog/species';

const TOTAL = new RegExp(`(?<![\\w#./-])${SPECIES_COUNT}(?![\\w/-]|\\.\\d)`, 'g');

/**
 * PrimeNG numbers its style attributes (`pc12=""`) with a counter shared by every test
 * file, so they are removed to keep HTML snapshots independent of the test order. For the
 * same reason, the ids of `SearchSelect` lists are renumbered from 0 in order of appearance.
 *
 * How many species the game has is written as `{species}`, so turning on more changes no snapshot;
 * the specs of the screens that tell it check the number.
 */
export function snapshotHtml(element: HTMLElement): string {
  const ids = new Map<string, number>();
  return element.innerHTML
    .replace(TOTAL, '{species}')
    .replace(/ pc\d+=""/g, '')
    .replace(/search-select-(\d+)/g, (_, id: string) => {
      if (!ids.has(id)) {
        ids.set(id, ids.size);
      }
      return `search-select-${ids.get(id)}`;
    });
}
