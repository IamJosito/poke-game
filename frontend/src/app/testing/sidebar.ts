/** Presses the log out button of the menu of a rendered screen */
export function logOutFromSidebar(element: HTMLElement): void {
  element.querySelector<HTMLButtonElement>('app-sidebar [data-testid="log-out"]')!.click();
}
