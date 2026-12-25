/** The name of this tab, kept when it is reloaded, to take its place back in the server */
export const TAB_NAME_KEY = 'pokegame.live-tab';

/** The header with it: the server forgets what a tab was doing once its stream is closed */
export const TAB_HEADER = 'X-Tab';

/** The name this tab gives itself for the server; only in the browser */
export function tabName(): string {
  let tab = sessionStorage.getItem(TAB_NAME_KEY);
  if (!tab) {
    // `randomUUID` is missing without https, as in a phone that tests the app of the computer
    tab = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
    sessionStorage.setItem(TAB_NAME_KEY, tab);
  }
  return tab;
}
