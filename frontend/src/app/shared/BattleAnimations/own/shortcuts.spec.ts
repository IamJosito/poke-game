import { Fighter, Frame, frameAt, Place } from './frame';
import { K, ofPieces } from './pieces';
import { X } from './shortcuts';

const you: Fighter = { x: 128, y: 172, h: 124, foot: 234, mx: 166, my: 136, k: 1.24 };
const rival: Fighter = { x: 380, y: 92, h: 100, foot: 142, mx: 346, my: 86, k: 1 };
const PLACE: Place = { w: 512, h: 238, attacker: you, defender: rival, dir: 1 };

const show = (piece: () => void, t = 0.5): Frame =>
  frameAt(ofPieces(1.2, 7, [], piece).draw, t, PLACE);

describe('the shortcuts of the moves', () => {
  it('run into the other one, get there when told and go back', () => {
    const run = () => X.R(0.5, { in: 0.2, stay: 0.1 });

    // First it takes a step back
    expect(show(run, 0.2).a.x).toBeLessThan(0);
    expect(show(run, 0.55).a.x).toBeCloseTo(rival.x - 62 - you.x);
    expect(show(run, 1).a.x).toBeCloseTo(0);
  });

  it('hit harder than a plain blow, and with flames', () => {
    const [plain, big, fire] = [
      show(() => K.hit(0.4)),
      show(() => X.big(0.4, 'agua')),
      show(() => X.fh(0.4)),
    ];

    expect(big.shake).toBeGreaterThan(plain.shake);
    expect(big.front.fire.length).toBeGreaterThan(plain.front.fire.length);
    expect(new Set(fire.front.fire.map(([, , , , fuel]) => fuel))).toEqual(new Set(['n']));
  });

  it('point upwards over the attacker and downwards over the other one', () => {
    const up = show(() => X.up(2, 'oro', 0.2)).front.gl;
    const down = show(() => X.down(3, 'metal', 0.2)).front.gl;

    expect(up.map(([figure, , , , angle]) => [figure, angle])).toEqual([
      ['flecha', 0],
      ['flecha', 0],
    ]);
    expect((up[0][1] + up[1][1]) / 2).toBeCloseTo(you.x);
    expect(down.map(([, , , , angle]) => angle)).toEqual([Math.PI, Math.PI, Math.PI]);
    expect(down[1][1]).toBeCloseTo(rival.x);
  });

  it('hurt the attacker with its own move', () => {
    const { a, d, front } = show(() => X.recoil(0.4));

    expect(a.x).not.toBe(0);
    expect(d.x).toBe(0);
    expect(front.spark.length).toBeGreaterThan(0);
  });

  it('give the points of an arc', () => {
    const points = X.arc(10, 20, 5, 0, Math.PI, 0.5, 2);

    expect(points.flat().map((value) => +value.toFixed(3))).toEqual([15, 20, 10, 22.5, 5, 20]);
  });
});
