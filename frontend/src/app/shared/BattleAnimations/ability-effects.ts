/**
 * The effects of the abilities in the designs: arrows and label of a stat, glow and bolts. Their
 * look and movement are in `Battle/battle-effects.scss`
 */

/** The centre and height of the Pokémon in the scene; `compact` in the scene of the phone */
export type EffectSpot = { x: number; y: number; h: number; compact: boolean };

const SVG = 'http://www.w3.org/2000/svg';
const ARROW_DOWN = 'M12 4v15M6 13l6 6 6-6';
const ARROW_UP = 'M12 20V5M6 11l6-6 6 6';
const BOLT = 'M13 2L4 14h6l-1 8 9-12h-6z';

/** Where each arrow and bolt goes from the centre, as drawn in the designs */
const ARROWS_X = [-40, -14, 12, 38];
const ZAPS = {
  wide: {
    size: 52,
    at: [
      [-50, -55],
      [30, -70],
      [-20, -5],
      [45, -15],
    ],
  },
  compact: {
    size: 34,
    at: [
      [-34, -38],
      [20, -46],
      [-14, -4],
      [30, -10],
    ],
  },
};

function span(
  document: Document,
  className: string,
  left: number,
  top: number,
  delay = 0,
): HTMLSpanElement {
  const element = document.createElement('span');
  element.className = className;
  element.style.left = `${Math.round(left)}px`;
  element.style.top = `${Math.round(top)}px`;
  if (delay) {
    element.style.setProperty('--hb-delay', `${delay}s`);
  }
  return element;
}

function icon(document: Document, path: string, filled: boolean): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', filled ? 'currentColor' : 'none');
  if (!filled) {
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '3');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
  }
  const shape = svg.appendChild(document.createElementNS(SVG, 'path'));
  shape.setAttribute('d', path);
  return svg;
}

export function statEffect(
  document: Document,
  { x, y, h }: EffectSpot,
  label: string,
  down: boolean,
): Element[] {
  const way = down ? 'down' : 'up';
  const top = y - h * 0.28 - 21;
  const arrows = ARROWS_X.map((offset, index) => {
    const arrow = span(
      document,
      `hb-arrow ${way}`,
      x + offset,
      top + (index % 2) * 16,
      index * 0.25,
    );
    arrow.append(icon(document, down ? ARROW_DOWN : ARROW_UP, false));
    return arrow;
  });
  const chip = span(document, `hb-chip ${way}`, x, y + h * 0.012 + 2.3);
  chip.textContent = label;
  return [...arrows, chip];
}

/** `color` is that of the types other than Fire, whose glow is the one of the design */
export function glowEffect(
  document: Document,
  { x, y, h, compact }: EffectSpot,
  color?: string,
): Element[] {
  const size = h + (compact ? 20 : 30);
  const glow = span(document, 'hb-glow', x - size / 2, y - size / 2);
  glow.style.width = `${Math.round(size)}px`;
  glow.style.height = `${Math.round(size)}px`;
  if (color) {
    glow.style.setProperty('--hb-color', color);
    glow.classList.add('typed');
  }
  return [glow];
}

export function zapEffect(document: Document, { x, y, compact }: EffectSpot): Element[] {
  const { size, at } = compact ? ZAPS.compact : ZAPS.wide;
  return at.map(([left, top], index) => {
    const zap = span(document, 'hb-zap', x + left, y + top, index * 0.2);
    zap.style.width = `${size}px`;
    zap.style.height = `${size}px`;
    zap.append(icon(document, BOLT, true));
    return zap;
  });
}
