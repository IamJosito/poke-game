import { newMarks } from './frame';
import { paintPixels } from './pixels';

describe('paintPixels', () => {
  /** Paints over dots that are already there, as [red, green, blue, alpha] */
  function paint(width: number, dots: number[][]): number[][] {
    const image = { data: new Uint8ClampedArray(dots.flat()) };
    const pen = {
      canvas: { width, height: dots.length / width },
      setTransform: vi.fn(),
      clearRect: vi.fn(),
      getImageData: () => image,
      putImageData: vi.fn(),
    };
    paintPixels(pen as unknown as CanvasRenderingContext2D, newMarks());
    expect(pen.putImageData).toHaveBeenCalledWith(image, 0, 0);
    return dots.map((_, index) => [...image.data.slice(index * 4, index * 4 + 4)]);
  }

  it('gives each dot the nearest colour of the palette', () => {
    expect(
      paint(4, [
        [255, 255, 255, 255],
        [238, 74, 36, 255],
        [250, 146, 33, 255],
        [0, 0, 0, 0],
      ]),
    ).toEqual([
      [255, 255, 255, 255],
      [238, 74, 36, 255],
      [255, 143, 31, 255],
      [0, 0, 0, 0],
    ]);
  });

  it('turns half of the dots of something half see-through into nothing', () => {
    const alphas = paint(
      4,
      Array.from({ length: 16 }, () => [255, 255, 255, 128]),
    ).map(([, , , alpha]) => alpha);

    expect(alphas.filter((alpha) => alpha === 255)).toHaveLength(8);
    expect(alphas.filter((alpha) => alpha === 0)).toHaveLength(8);
  });
});
