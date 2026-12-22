import { pageCenter, pagePoint, pageRect, pageZoom } from './page-zoom';

describe('page zoom', () => {
  const element = document.createElement('div');
  element.getBoundingClientRect = () =>
    ({ left: 160, top: 80, right: 480, bottom: 240, width: 320, height: 160 }) as DOMRect;

  const zoomTo = (value: number) =>
    Object.defineProperty(document.documentElement, 'currentCSSZoom', {
      value,
      configurable: true,
    });

  afterEach(() => {
    Reflect.deleteProperty(document.documentElement, 'currentCSSZoom');
  });

  it('changes nothing without zoom, nor in a browser that does not tell it', () => {
    expect(pageZoom()).toBe(1);
    expect(pageRect(element)).toMatchObject({ left: 160, width: 320 });
    expect(pagePoint(new MouseEvent('click', { clientX: 32, clientY: 16 }))).toEqual({
      x: 32,
      y: 16,
    });
  });

  it('converts the pixels of the window into those of the page', () => {
    zoomTo(1.6);

    expect(pageRect(element)).toEqual({
      left: 100,
      top: 50,
      right: 300,
      bottom: 150,
      width: 200,
      height: 100,
    });
    expect(pageCenter(element)).toEqual({ x: 200, y: 100 });
    expect(pagePoint(new MouseEvent('click', { clientX: 32, clientY: 16 }))).toEqual({
      x: 20,
      y: 10,
    });
  });
});
