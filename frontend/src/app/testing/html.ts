/**
 * PrimeNG numbers its style attributes (`pc12=""`) with a counter shared by every test
 * file, so they are removed to keep HTML snapshots independent of the test order.
 */
export function snapshotHtml(element: HTMLElement): string {
  return element.innerHTML.replace(/ pc\d+=""/g, '');
}
