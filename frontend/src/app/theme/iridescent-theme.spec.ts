import { readFileSync } from 'node:fs';

/** The tokens of the top-level block that opens with `selector` */
function tokens(styles: string, selector: RegExp): Map<string, string> {
  const start = styles.search(selector);
  if (start < 0) {
    throw new Error(`No block matching ${selector} in _pokegame.scss`);
  }
  const block = styles.slice(start, styles.indexOf('}', start));
  return new Map(
    [...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()]),
  );
}

function luminance(hex: string): number {
  const full = hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join('')}` : hex;
  const [r, g, b] = [1, 3, 5].map((at) => {
    const channel = parseInt(full.slice(at, at + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

describe('iridescent theme', () => {
  const styles = readFileSync('src/_pokegame.scss', 'utf8');
  // Kanto's colours are the default ones, so its block is also the `:root` one
  const root = tokens(styles, /^:root,\s*\[data-theme='kanto'\]\s*\{/m);
  const theme = tokens(styles, /^\[data-theme='iridescent'\]\s*\{/m);
  const token = (name: string) => theme.get(name) ?? root.get(name)!;

  it('defines every token the other themes define, and no other', () => {
    expect([...theme.keys()].sort()).toEqual(
      [...tokens(styles, /^\[data-theme='lavender'\]\s*\{/m).keys()].sort(),
    );
  });

  it.each([
    ['--txt', ['--bg', '--side', '--panel', '--inner', '--navt', '--navb', '--deep', '--innerh']],
    ['--mut', ['--bg', '--side', '--panel', '--inner', '--navt', '--navb', '--deep']],
    ['--ink', ['--card', '--card2', '--cardt', '--cardb', '--soft', '--tagb']],
    ['--ink2', ['--card', '--card2', '--cardt', '--cardb', '--soft']],
    ['--tagd', ['--tagb', '--card']],
  ])('reads %s on its surfaces at 4.5:1 or more', (text, surfaces) => {
    const low = surfaces.filter((surface) => contrast(token(text), token(surface)) < 4.5);

    expect(low).toEqual([]);
  });
});
