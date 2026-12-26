import { vi } from 'vitest';

/**
 * Canvases that jsdom does not have: they draw nothing, but keep what was asked for that is not a
 * number, which a real one would skip without a word
 */
export function fakeCanvas(): { wrong: string[]; drawn: () => number } {
  const wrong: string[] = [];
  let drawn = 0;
  const check = (name: string, args: unknown[]) => {
    drawn += ['fill', 'stroke', 'fillRect'].includes(name) ? 1 : 0;
    if (args.some((arg) => typeof arg === 'number' && !Number.isFinite(arg))) {
      wrong.push(`${name}(${args.join(', ')})`);
    }
  };
  vi.stubGlobal('Path2D', class {});
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:,');
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
    this: HTMLCanvasElement,
  ) {
    const known: Record<string, unknown> = {
      canvas: this,
      getImageData: (_x: number, _y: number, width: number, height: number) => ({
        data: new Uint8ClampedArray(width * height * 4),
      }),
      createRadialGradient: (...args: unknown[]) => {
        check('createRadialGradient', args);
        return { addColorStop: (at: number) => check('addColorStop', [at]) };
      },
    };
    return new Proxy(known, {
      get: (target, name: string) =>
        name in target ? target[name] : (...args: unknown[]) => check(name, args),
      set: (target, name: string, value) => {
        check(name, [value]);
        target[name] = value;
        return true;
      },
    }) as unknown as CanvasRenderingContext2D;
  } as never);
  return { wrong, drawn: () => drawn };
}
