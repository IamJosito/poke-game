import { fakeCanvas } from '../../../testing/fake-canvas';
import { Fighter, Frame, frameAt, Place } from './frame';
import { FIGURES } from './figures';
import { drawMarks } from './marks';
import { P5, Material } from './palettes';
import { K, ofPieces } from './pieces';
import { SCENERIES } from './scenery';

const you: Fighter = { x: 128, y: 172, h: 124, foot: 234, mx: 166, my: 136, k: 1.24 };
const rival: Fighter = { x: 380, y: 92, h: 100, foot: 142, mx: 346, my: 86, k: 1 };
const PLACE: Place = { w: 512, h: 238, attacker: you, defender: rival, dir: 1 };

/** What each piece leaves on the frame, called as the animations of the design do */
const PIECES: Record<string, () => void> = {
  lz: () => K.lz('A', 'agua'),
  dk: () => K.dk(),
  tint: () => K.tint('D', 'agua', 0.5, 0, 1),
  wash: () => K.wash('agua', 0.3, 0, 1),
  quake: () => K.quake(0, 1),
  gl: () => K.gl('hoja', 1, 2, 9, 0, 'planta'),
  ln: () =>
    K.ln(
      [
        [0, 0],
        [9, 9],
      ],
      4,
      'agua',
    ),
  pf: () => K.pf(1, 2, 9, 1, 'arena'),
  hit: () => K.hit(0.3),
  blink: () => K.blink(0, 1),
  blinkA: () => K.blinkA(0, 1),
  run: () => K.run(0, 0.3, 0.8, 1),
  hop: () => K.hop(0, 1),
  sway: () => K.sway(0, 1),
  spin: () => K.spin(0, 1),
  lean: () => K.lean(0, 1),
  size: () => K.size('A', 2, 0, 1),
  ghosts: () => K.ghosts(0, 1),
  gather: () => (K.gather('oro', 0, 1), K.gather('oro', 0, 1, { k: 'bola' })),
  jet: () => (K.jet('agua', { t0: 0 }), K.jet('agua', { t0: 0, k: 'gota' })),
  ball: () => K.ball('agua', 0, 1, { k: 'bola' }),
  shots: () => K.shots('aguja', 'agua', { tail: 2 }),
  rain: () => (K.rain('gota', 'agua', { w: 'all' }), K.rain(null, 'agua')),
  orbit: () => (K.orbit('bola', 'oro', { spin: 2 }), K.orbit(null, 'oro')),
  rise: () => (K.rise('mas', 'cura', { spin: 1 }), K.rise(null, 'cura', { down: 1 })),
  aura: () => K.aura('n'),
  rings: () => K.rings('agua'),
  waves: () => (K.waves('agua'), K.waves('agua', { k: 'nota' })),
  beam: () => K.beam('hielo', 0, 1, { tw: 6, k: 'aural', jag: 4 }),
  bolt: () => (K.bolt(0.4), K.bolt(0.4, { p: 'psi', from: 'M', to: 'C' })),
  crackle: () => (K.crackle(0, 1), K.crackle(0, 1, { p: 'psi' })),
  cuts: () => K.cuts('metal', { t0: 0.4, n: 2, dq: 1 }),
  strike: () => K.strike('puno', 'lucha', 0.2, 0.6),
  jaws: () => K.jaws('oscuro', 0.2, 0.5, { again: 1 }),
  spikes: () => K.spikes('pua', 'roca', { t0: 0.3 }),
  cracks: () => K.cracks('roca', 0.2, 1),
  tornado: () => (K.tornado('n'), K.tornado('agua', { k: 'gota' })),
  drain: () => (K.drain('planta', { t0: 0.2 }), K.drain('planta', { t0: 0.2, k: 'bola' })),
  heal: () => K.heal(0, 1),
  icon: () =>
    (['pop', 'float', 'shake', 'beat'] as const).forEach((mode) =>
      K.icon('duda', 'oro', 0, 1, { mode }),
    ),
  wall: () => K.wall('luz', 0, 1),
  clouds: () => K.clouds('arena', { t0: 0, from: 'A' }),
  winds: () => K.winds('viento', { t0: 0, t1: 0.6, back: 1 }),
  flash: () => K.flash(0.45),
  sky: () => K.sky(SCENERIES.sun, 1),
  fade: () => K.fade('A', 0.2, 0, 1),
  water: () => K.water(120),
  burst: () => K.burst(0.3, 9, 9),
  sparks: () => K.sparks(0.3, 9, 9),
  F: () => K.F(9, 9, 9, 0.5),
  flames: () => K.flames(9, 9, 50, 50, 9, 9, 1),
  light: () => K.light(9, 9, 50, '1,2,3', 1),
};

const show = (piece: () => void, t = 0.5): Frame =>
  frameAt(ofPieces(1.2, 7, [], piece).draw, t, PLACE);

describe('the pieces of the animations', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('are all here', () => {
    const helpers = ['env', 'pos', 'foot', 'ang', 'lower'];
    expect(Object.keys(K).filter((name) => !(name in PIECES))).toEqual(helpers);
    expect(show(() => expect(K.ang()).toBeLessThan(0))).toBeDefined();
  });

  it.each(Object.keys(PIECES))('%s changes what is seen, and always the same way', (name) => {
    const nothing = JSON.stringify(show(() => undefined));

    const seen = JSON.stringify(show(PIECES[name]));

    expect(seen).not.toBe(nothing);
    expect(JSON.stringify(show(PIECES[name]))).toBe(seen);
  });

  it('are drawn at every instant without a wrong number', () => {
    const canvas = fakeCanvas();
    const pen = document.createElement('canvas').getContext('2d')!;
    for (const piece of Object.values(PIECES)) {
      for (let t = 0; t <= 1.2; t += 0.1) {
        const { front, back } = show(piece, t);
        drawMarks(pen, back);
        drawMarks(pen, front);
      }
    }
    expect(canvas.wrong).toEqual([]);
  });

  it('brings a terrain with it, where it is drawn once it is there', () => {
    const misty = show(() => K.sky(SCENERIES.misty, 1));
    const psychic = show(() => K.sky(SCENERIES.psychic, 1));

    expect(misty.front.puff.length + misty.back.puff.length).toBe(17);
    expect(misty.front.gl.length).toBe(12);
    expect(psychic.back.ln.length).toBe(6);
    expect(psychic.wobble).toBeCloseTo(0.9);
  });

  it('draws every figure and the marks no piece uses', () => {
    const canvas = fakeCanvas();
    const pen = document.createElement('canvas').getContext('2d')!;
    const colours = Object.keys(P5) as Material[];
    const { front } = show(() => {
      FIGURES.forEach((figure, index) =>
        K.gl(figure, 9, 9, 14, 0, colours[index % colours.length]),
      );
    });
    front.dome.push([100, 100, 70, 1, 0.5, 0.5], [100, 100, 70, 1, -1, 1, -1]);
    front.orb.push([9, 9, 9]);
    front.slash.push([9, 9, 60, 1, 0]);
    front.streak.push([0, 0, 9, 9, 1]);

    drawMarks(pen, front);

    expect(canvas.wrong).toEqual([]);
    expect(canvas.drawn()).toBeGreaterThan(FIGURES.length);
  });
});
