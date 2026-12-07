/** Presses the log out button of the menu of a rendered screen */
export function logOutFromSidebar(element: HTMLElement): void {
  [...element.querySelectorAll<HTMLButtonElement>('app-sidebar button')]
    .find((button) => button.textContent?.trim() === 'Log out')!
    .click();
}
