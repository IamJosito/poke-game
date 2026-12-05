import {
  clampDrag,
  flightFrame,
  FLIGHT_PATHS,
  flightSeconds,
  IDEAL_FLICK,
  isThrow,
  landingPoint,
  MIN_FLICK,
  releaseVelocity,
} from './throw-physics';
import { FlightStyle } from './balls/ball.model';

const STYLES = Object.keys(FLIGHT_PATHS) as FlightStyle[];
const rounded = (value: object) =>
  Object.fromEntries(Object.entries(value).map(([k, v]) => [k, Math.round(v * 100) / 100 + 0]));

describe('throw physics', () => {
  it('keeps the dragged ball near its resting place', () => {
    expect(clampDrag({ x: 500, y: -500 }, 200)).toEqual({ x: 200, y: -70 });
    expect(clampDrag({ x: -500, y: 500 }, 200)).toEqual({ x: -200, y: 20 });
    expect(clampDrag({ x: 5, y: -5 }, 200)).toEqual({ x: 5, y: -5 });
  });

  it('measures the speed at the end of the drag only', () => {
    const samples = [
      { x: 0, y: 500, time: 0 },
      { x: 0, y: 500, time: 500 },
      { x: 20, y: 400, time: 550 },
      { x: 40, y: 300, time: 600 },
    ];

    expect(releaseVelocity(samples)).toEqual({ x: 400, y: -2000 });
    expect(releaseVelocity([])).toEqual({ x: 0, y: 0 });
    expect(releaseVelocity(samples.slice(0, 1))).toEqual({ x: 0, y: 0 });
  });

  it('only counts an upward flick as a throw', () => {
    expect(isThrow({ x: 0, y: -MIN_FLICK })).toBe(true);
    expect(isThrow({ x: 900, y: -MIN_FLICK + 1 })).toBe(false);
    expect(isThrow({ x: 0, y: 900 })).toBe(false);
  });

  it('sends the ball further the faster the flick, in its direction', () => {
    const from = { x: 10, y: 0 };
    const land = (x: number, y: number) => rounded(landingPoint(from, { x, y }, 200));

    expect(land(0, -IDEAL_FLICK)).toEqual({ x: 10, y: -200 });
    expect(land(IDEAL_FLICK / 2, -IDEAL_FLICK)).toEqual({ x: 110, y: -200 });
    expect(land(0, -IDEAL_FLICK / 4)).toEqual({ x: 10, y: -100 });
    // However hard the flick, the ball stays in sight
    expect(land(0, -IDEAL_FLICK * 100)).toEqual({ x: 10, y: -360 });
  });

  it('lands where aimed with every way of flying', () => {
    const from = { x: -20, y: -30 };
    const to = { x: 60, y: -220 };

    for (const style of STYLES) {
      expect(rounded(flightFrame(style, from, to, 0))).toEqual({ ...from, scale: 1, opacity: 1 });
      expect(rounded(flightFrame(style, from, to, 1))).toEqual({ ...to, scale: 0.75, opacity: 1 });
    }
    expect(
      Object.fromEntries(STYLES.map((s) => [s, rounded(flightFrame(s, from, to, 0.375))])),
    ).toMatchSnapshot();
  });

  it('takes less time with quicker balls', () => {
    expect(flightSeconds(0.3)).toBeCloseTo(0.525);
    expect(flightSeconds(1.6)).toBeCloseTo(0.85);
  });
});
