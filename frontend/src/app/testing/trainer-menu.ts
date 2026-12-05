import { TestBed } from '@angular/core/testing';

/** Opens the trainer menu of a rendered screen and presses its log out button */
export function logOutFromTrainerMenu(element: HTMLElement): void {
  element.querySelector<HTMLButtonElement>('button[aria-label="Trainer menu"]')!.click();
  TestBed.tick();
  [...element.querySelectorAll<HTMLButtonElement>('nav[aria-label="Trainer menu"] button')]
    .find((button) => button.textContent?.trim() === 'Log out')!
    .click();
}
