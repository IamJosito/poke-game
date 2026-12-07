import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { storeSession } from '../../testing/session';
import { NavDrawerComponent } from './nav-drawer';

describe('NavDrawerComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup() {
    storeSession();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    const fixture = TestBed.createComponent(NavDrawerComponent);
    const closed = vi.fn();
    const cardRequested = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    fixture.componentInstance.cardRequested.subscribe(cardRequested);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    return { element, closed, cardRequested, dialog: element.querySelector('dialog')! };
  }

  it('holds the menu of the trainer', async () => {
    const { element, dialog } = await setup();

    expect(dialog.getAttribute('aria-label')).toBe('Navigation');
    expect(element.querySelector('app-sidebar nav')).not.toBeNull();
  });

  it('closes with the button, the backdrop, Escape and after choosing something', async () => {
    const { element, closed, dialog } = await setup();

    element.querySelector<HTMLButtonElement>('button[aria-label="Close the menu"]')!.click();
    dialog.click();
    const escape = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(escape);
    element.querySelector<HTMLAnchorElement>('a[href="/pokedex"]')!.click();
    expect(closed).toHaveBeenCalledTimes(4);
    expect(escape.defaultPrevented).toBe(true);

    element.querySelector('nav')!.click();
    expect(closed).toHaveBeenCalledTimes(4);
  });

  it('passes on the request for the trainer card', async () => {
    const { element, cardRequested } = await setup();

    element.querySelector<HTMLButtonElement>('[data-testid="open-card"]')!.click();

    expect(cardRequested).toHaveBeenCalledTimes(1);
  });
});
