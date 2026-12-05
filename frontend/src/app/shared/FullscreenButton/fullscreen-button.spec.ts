import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../testing/html';
import { FullscreenButtonComponent } from './fullscreen-button';

describe('FullscreenButtonComponent', () => {
  const original = window.matchMedia;

  afterEach(() => {
    window.matchMedia = original;
    for (const key of ['fullscreenEnabled', 'fullscreenElement', 'exitFullscreen']) {
      Reflect.deleteProperty(document, key);
    }
    Reflect.deleteProperty(document.documentElement, 'requestFullscreen');
    localStorage.clear();
  });

  const define = (target: object, key: string, value: unknown) =>
    Object.defineProperty(target, key, { value, configurable: true });

  /** A phone whose browser answers these media queries, with or without full screen */
  async function setup({ queries = ['(pointer: coarse)'], supported = true } = {}) {
    window.matchMedia = ((query: string) => ({
      matches: queries.includes(query),
    })) as typeof window.matchMedia;
    let fullscreen: Element | null = null;
    const change = (element: Element | null) => {
      fullscreen = element;
      document.dispatchEvent(new Event('fullscreenchange'));
      return Promise.resolve();
    };
    const request = vi.fn(() => change(document.documentElement));
    const exit = vi.fn(() => change(null));
    define(document, 'fullscreenEnabled', supported);
    Object.defineProperty(document, 'fullscreenElement', {
      get: () => fullscreen,
      configurable: true,
    });
    define(document, 'exitFullscreen', exit);
    define(document.documentElement, 'requestFullscreen', request);

    const fixture = TestBed.createComponent(FullscreenButtonComponent);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const button = () => element.querySelector('button')!;
    const press = async () => {
      button().click();
      await fixture.whenStable();
    };
    const help = () => element.querySelector('#fullscreen-help');
    return { fixture, element, request, exit, button, press, help };
  }

  it('goes full screen and back', async () => {
    const { element, request, exit, button, press, help } = await setup();
    expect(button().getAttribute('aria-label')).toBe('Full screen');
    expect(snapshotHtml(element)).toMatchSnapshot('windowed');

    await press();
    expect(request).toHaveBeenCalledWith({ navigationUI: 'hide' });
    expect(button().getAttribute('aria-label')).toBe('Exit full screen');
    expect(snapshotHtml(element)).toMatchSnapshot('full screen');

    await press();
    expect(exit).toHaveBeenCalled();
    expect(button().getAttribute('aria-label')).toBe('Full screen');
    expect(help()).toBeNull();
  });

  it('explains the home screen where the browser has no full screen', async () => {
    const { fixture, element, request, press, help } = await setup({ supported: false });

    await press();
    expect(request).not.toHaveBeenCalled();
    expect(snapshotHtml(element)).toMatchSnapshot();

    document.body.click();
    await fixture.whenStable();
    expect(help()).toBeNull();

    await press();
    element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(help()).toBeNull();
  });

  it('explains the home screen when the browser refuses', async () => {
    const { request, press, help } = await setup();
    request.mockRejectedValue(new TypeError('denied'));

    await press();

    expect(help()).not.toBeNull();
  });

  it.each([
    ['with a mouse', []],
    ['from the home screen', ['(pointer: coarse)', '(display-mode: standalone)']],
    ['installed as full screen', ['(pointer: coarse)', '(display-mode: fullscreen)']],
  ])('is not offered %s', async (_, queries) => {
    const { element } = await setup({ queries });

    expect(element.querySelector('button')).toBeNull();
  });
});
