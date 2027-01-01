/**
 * What the Sparkle throw of the shiny token shop draws on the scene: a trail of glows and stars
 * behind the ball, a burst where it hits and a ring where it lands. Everything sits between the
 * Pokémon and the ball, and only its scale and opacity are ever animated, so it stays cheap on a
 * phone. Browser only.
 */
export const SPARKLE_COLORS = ['#7ef2ff', '#b79bff', '#ff9fd8', '#ffe27a', '#8dffc4'] as const;

/** How the ball glows in the air and once it has landed */
export const FLIGHT_GLOW = 'drop-shadow(0 0 10px #b79bff)';
export const LANDED_GLOW = 'drop-shadow(0 0 12px #ffe27a)';

/** Moments of the flight, from 0 to 1, at which a glow and a star are left behind */
export const TRAIL_STOPS = [0.1, 0.26, 0.42, 0.58, 0.74] as const;

/** Marks what has to be removed once the throw is over */
const MARK = 'data-sparkle';
/** Narrower scenes take the sizes drawn for a phone */
const PHONE_WIDTH = 600;
/** Scenes lower than this one, as in the preview of the Workshop, take everything smaller */
const FULL_HEIGHT = 440;

const GLOW_SIZES = [20, 26, 32, 38, 44];
const PHONE_GLOW_SIZES = [16, 21, 26, 30, 35];
const STAR_SIZES = [14, 17, 20, 23, 26];
/** Where each star of the trail is from its glow, in pixels */
const STAR_OFFSETS = [
  [-26, -6],
  [24, -8],
  [-34, 4],
  [30, -10],
  [-36, -8],
] as const;

/** A star: how far from the middle, in percent of the scene, its size and its colour */
type Spot = [dx: number, dy: number, size: number, color: number];

const BURST_STARS: Spot[] = [
  [-15.4, -24, 34, 0],
  [15.4, -20, 24, 1],
  [-17.5, 16, 20, 2],
  [17.5, 22, 30, 3],
  [0, -34, 18, 4],
  [3.5, 32, 16, 0],
];
const PHONE_BURST_STARS: Spot[] = [
  [-22, -19.2, 34, 0],
  [22, -16, 24, 1],
  [-25, 12.8, 20, 2],
  [25, 17.6, 30, 3],
  [0, -27.2, 18, 4],
  [5, 25.6, 16, 0],
];
const RING_STARS: Spot[] = [
  [-11.7, -13, 22, 0],
  [11.7, -16, 28, 1],
  [-7.2, -25, 14, 2],
  [8.1, -4, 18, 3],
  [-13.5, 0, 12, 4],
];
const PHONE_RING_STARS: Spot[] = [
  [-18.2, -13, 22, 0],
  [18.2, -16, 28, 1],
  [-11.2, -25, 14, 2],
  [12.6, -4, 18, 3],
  [-21, 0, 12, 4],
];

type Layer = {
  /** Where the glows go: under the ball, over the Pokémon */
  before: HTMLElement;
};

/** The glow and the star number `index` of the trail, where the ball is now */
export function sparkleTrail({ before }: Layer, ball: Element, index: number): HTMLElement[] {
  const { phone, scale, point } = measure(before);
  const { x, y } = point(ball);
  const color = SPARKLE_COLORS[index];
  const size = (phone ? PHONE_GLOW_SIZES : GLOW_SIZES)[index] * scale;
  const [dx, dy] = STAR_OFFSETS[index];
  return [
    add(
      before,
      'glow',
      `left:${x}%;top:${y}%;${square(size)}border-radius:50%;` +
        `background:radial-gradient(circle,#fff 15%,${color} 55%,transparent 72%)`,
    ),
    star(before, x, y, STAR_SIZES[index] * scale, color, [dx * scale, dy * scale]),
  ];
}

/** The iridescent burst, its ring and its stars around what the ball hit */
export function sparkleBurst({ before }: Layer, target: Element): HTMLElement[] {
  const { phone, scale, point } = measure(before);
  const { x, y } = point(target);
  const at = `left:${x}%;top:${y}%;border-radius:50%;`;
  const mask = 'radial-gradient(circle,#000 25%,transparent 70%)';
  const [first] = SPARKLE_COLORS;
  const burst = add(before, 'burst', `${at}${square((phone ? 270 : 380) * scale)}`);
  // One by one: a style with a value the parser does not know would lose them all
  burst.style.setProperty(
    'background',
    `radial-gradient(circle,#fff 0 12%,rgba(255,255,255,.6) 22%,transparent 46%),` +
      `conic-gradient(${[...SPARKLE_COLORS, first].join(',')})`,
  );
  burst.style.setProperty('-webkit-mask', mask);
  burst.style.setProperty('mask', mask);
  return [
    burst,
    add(
      before,
      'circle',
      `${at}${square((phone ? 167 : 235) * scale)}border:4px solid #fff;` +
        `box-shadow:0 0 0 4px #b79bff,0 0 30px #7ef2ff`,
    ),
    ...stars(before, { x, y }, phone ? PHONE_BURST_STARS : BURST_STARS, scale),
  ];
}

/** The ring on the ground under the ball that has just landed, and its stars */
export function sparkleRing({ before }: Layer, ball: Element): HTMLElement[] {
  const { phone, scale, point } = measure(before);
  const { x, y } = point(ball);
  const width = (phone ? 150 : 200) * scale;
  const height = (phone ? 50 : 66) * scale;
  return [
    add(
      before,
      'ring',
      `left:${x}%;top:${y}%;width:${width}px;height:${height}px;` +
        `margin:${-height / 2}px 0 0 ${-width / 2}px;border-radius:50%;border:4px solid #fff;` +
        `box-shadow:0 0 0 3px #b79bff,0 0 22px #7ef2ff,inset 0 0 18px #ff9fd8`,
    ),
    ...stars(before, { x, y }, phone ? PHONE_RING_STARS : RING_STARS, scale),
  ];
}

/** Takes off the scene whatever a throw left on it */
export function clearSparkles(scene: Element): void {
  scene.querySelectorAll(`[${MARK}]`).forEach((element) => element.remove());
}

function measure(before: HTMLElement) {
  const frame = before.getBoundingClientRect();
  const width = frame.width || 1;
  const height = frame.height || 1;
  return {
    phone: frame.width > 0 && frame.width < PHONE_WIDTH,
    scale: frame.height ? Math.min(1, frame.height / FULL_HEIGHT) : 1,
    /** The middle of an element, in percent of the scene */
    point: (element: Element) => {
      const box = element.getBoundingClientRect();
      return {
        x: ((box.left + box.width / 2 - frame.left) / width) * 100,
        y: ((box.top + box.height / 2 - frame.top) / height) * 100,
      };
    },
  };
}

function square(size: number): string {
  return `width:${size}px;height:${size}px;margin:${-size / 2}px 0 0 ${-size / 2}px;`;
}

function stars(
  before: HTMLElement,
  { x, y }: { x: number; y: number },
  spots: Spot[],
  scale: number,
): HTMLElement[] {
  return spots.map(([dx, dy, size, color]) =>
    star(before, x + dx, y + dy, size * scale, SPARKLE_COLORS[color]),
  );
}

function star(
  before: HTMLElement,
  x: number,
  y: number,
  size: number,
  color: string,
  [dx, dy]: readonly [number, number] = [0, 0],
): HTMLElement {
  const element = add(
    before,
    'star',
    `left:calc(${x}% + ${dx}px);top:calc(${y}% + ${dy}px);${square(size)}` +
      `filter:drop-shadow(0 0 5px ${color})`,
  );
  element.innerHTML =
    `<svg viewBox="0 0 24 24" width="100%" height="100%" style="display:block">` +
    `<path d="M12 1l2.6 8.4L23 12l-8.4 2.6L12 23l-2.6-8.4L1 12l8.4-2.6z" ` +
    `fill="#fff" stroke="${color}" stroke-width="1.5"/></svg>`;
  return element;
}

function add(before: HTMLElement, kind: string, style: string): HTMLElement {
  const element = before.ownerDocument.createElement('span');
  element.setAttribute(MARK, kind);
  element.setAttribute('aria-hidden', 'true');
  element.style.cssText = `position:absolute;pointer-events:none;${style}`;
  before.parentElement?.insertBefore(element, before);
  return element;
}
