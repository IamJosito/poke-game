import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { storeSession } from '../../testing/session';
import { DRAWER_SLIDE_MS, NavDrawerComponent } from './nav-drawer';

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
    const boxRequested = vi.fn();
    fixture.componentInstance.boxRequested.subscribe(boxRequested);
    fixture.componentInstance.closed.subscribe(closed);
    fixture.componentInstance.cardRequested.subscribe(cardRequested);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    return {
      fixture,
      element,
      closed,
      cardRequested,
      boxRequested,
      dialog: element.querySelector('dialog')!,
    };
  }

  it('holds the menu of the trainer', async () => {
    const { element, dialog } = await setup();

    expect(dialog.getAttribute('aria-label')).toBe('Navigation');
    expect(element.querySelector('app-sidebar nav')).not.toBeNull();
  });

  it('holds what the bottom bar has on wider screens', async () => {
    const { element } = await setup();

    expect(element.querySelector('[data-drawer-info] app-fullscreen-button')).not.toBeNull();
    expect(
      element.querySelector('[data-drawer-info] [data-testid="patch-notes-button"]'),
    ).not.toBeNull();
    expect(element.querySelector('[data-drawer-info] [data-testid="project-link"]')).not.toBeNull();
  });

  it('holds what is coming, next to the close button since the title bar of phones has no room', async () => {
    const { fixture, element } = await setup();

    element.querySelector<HTMLButtonElement>('app-upcoming-menu > button')!.click();
    await fixture.whenStable();

    const panel = element.querySelector('#upcoming-menu')!;
    // Across the whole row, over the menu
    expect(panel.classList).toContain('inset-x-2');
    expect(panel.classList).toContain('absolute');
  });

  it('slides out and then closes with the button', async () => {
    const { fixture, element, closed, dialog } = await setup();

    element.querySelector<HTMLButtonElement>('button[aria-label="Close the menu"]')!.click();
    await fixture.whenStable();

    expect(dialog.classList).toContain('nav-drawer-leaving');
    expect(closed).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
  });

  it('closes with the backdrop, once even when it is clicked again while sliding out', async () => {
    const { closed, dialog } = await setup();

    dialog.click();
    dialog.click();

    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, DRAWER_SLIDE_MS));
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('closes with Escape', async () => {
    const { closed, dialog } = await setup();
    const escape = new Event('cancel', { cancelable: true });

    dialog.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
  });

  it('closes after choosing a page, but not for a click inside the menu', async () => {
    const { element, closed } = await setup();

    element.querySelector('nav')!.click();
    element.querySelector<HTMLAnchorElement>('a[href="/pokedex"]')!.click();

    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
  });

  it('passes on the request for the trainer card once it has slid out', async () => {
    const { element, cardRequested } = await setup();

    element.querySelector<HTMLButtonElement>('[data-testid="open-card"]')!.click();

    expect(cardRequested).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(cardRequested).toHaveBeenCalledTimes(1));
  });

  it('passes on the request for the Box once it has slid out', async () => {
    const { element, boxRequested } = await setup();

    element.querySelector<HTMLButtonElement>('[data-testid="open-box"]')!.click();

    await vi.waitFor(() => expect(boxRequested).toHaveBeenCalledTimes(1));
  });

  it('does not tell anyone when it is removed while sliding out', async () => {
    const { fixture, element, closed } = await setup();

    element.querySelector<HTMLButtonElement>('button[aria-label="Close the menu"]')!.click();
    fixture.destroy();
    await new Promise((resolve) => setTimeout(resolve, DRAWER_SLIDE_MS * 2));

    expect(closed).not.toHaveBeenCalled();
  });
});
