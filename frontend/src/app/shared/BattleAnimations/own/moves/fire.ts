import { Frame, OwnMove } from '../frame';
import { at, bang, burst, dim, embers, F, flames, go, hurt, light, sparks } from '../kit';
import { cl, inn, mix, out, rnd, soft, span, TAU } from '../maths';
import { K, ofPieces } from '../pieces';
import { trapFree } from './trap-free';

type Point = [x: number, y: number];

/** The light of the fire */
const HOT = '255,130,40';

const smoke = (
  s: Frame,
  t0: number,
  x: number,
  y: number,
  n: number,
  w: number,
  up: number,
  dark = 0,
  size = 7,
): void => {
  for (let i = 0; i < n; i++) {
    const a = (s.t - t0 - i * 0.05) / 0.6;
    if (a > 0 && a < 1)
      s.front.smoke.push([
        x + (rnd(i + 4) - 0.5) * w * (1 + a),
        y - a * up,
        size + a * size * 1.3,
        1 - a,
        dark,
      ]);
  }
};

const MOVES: Record<string, OwnMove> = {
  ember: {
    duration: 1.45,
    sounds: [
      [0.1, 'typeFire'],
      [0.54, 'impact'],
    ],
    draw(t, s, A, D, dir) {
      dim(s, 0.28, 0, 0.2, 1, 1.35);
      for (let i = 0; i < 5; i++) {
        const te = 0.14 + i * 0.13,
          u = (t - te) / 0.4,
          X = D.x + [-18, 14, -2, 24, -26][i],
          Y = D.y + [4, -18, 24, 12, -10][i],
          P = (v: number): Point => [
            mix(A.mx, X, v),
            mix(A.my, Y, v) - Math.sin(v * Math.PI) * (20 + 13 * (i % 3)),
          ];
        if (t > te - 0.06 && t < te + 0.1) s.a.x = -dir * 4;
        if (u > 0 && u < 1) {
          for (let j = 0; j < 6; j++) {
            const v = u - j * 0.05;
            if (v > 0) F(s, ...P(v), 9.5 - j * 1.5, 0.1 + j * 0.14);
          }
          light(s, ...P(u), 60, HOT, 0.7);
        }
        burst(s, te + 0.4, X, Y, { n: 8, R: 26, size: 8, life: 0.34, seed: i * 20 });
        sparks(s, te + 0.4, X, Y, { n: 6, R: 40, life: 0.35, seed: i * 9 });
        if (t > te + 0.4 && t < te + 0.55) light(s, X, Y, 80, HOT, 0.8);
      }
      hurt(s, 0.54, 1.2, 5);
    },
  },
  flamethrower: {
    duration: 1.9,
    sounds: [
      [0.1, 'typeFire'],
      [0.6, 'typeFire'],
      [0.75, 'impact'],
    ],
    draw(t, s, A, D, dir) {
      dim(s, 0.45, 0.05, 0.35, 1.4, 1.8);
      s.a.x = dir * (-8 * Math.sin(Math.PI * span(t, 0, 0.32)) + (t > 0.32 && t < 1.25 ? 4 : 0));
      hurt(s, 0.72, 1.5, 7);
      if (t < 0.4)
        for (let i = 0; i < 9; i++) {
          const a = i * 0.7 + t * 3,
            r = 30 * (1 - span(t, 0.02 * i, 0.3));
          if (r > 1) s.front.spark.push([A.mx + Math.cos(a) * r, A.my + Math.sin(a) * r, 2.4, 'f']);
        }
      for (let i = 0; i < 46; i++) {
        const a = (t - 0.3 - i * 0.021) / 0.62;
        if (a < 0 || a > 1) continue;
        const u = Math.min(1, a * 1.5),
          late = cl((a - 0.66) / 0.34);
        F(
          s,
          mix(A.mx, D.x - 6 * dir, u) + (rnd(i + 50) - 0.5) * 50 * late,
          mix(A.my, D.y + 6, u) - Math.sin(u * Math.PI) * 10 + (rnd(i) - 0.5) * 38 * u - late * 40,
          mix(5, 21, Math.sqrt(u)) * (1 - late * 0.85),
          a,
        );
      }
      embers(s, 0.75, 1.4, D.x, D.y + 24, 90, 90, 28);
      smoke(s, 1.25, D.x, D.y + 10, 7, 60, 50);
      const f = span(t, 0.3, 0.7),
        L = span(t, 0.3, 0.5) * (1 - span(t, 1.35, 1.75));
      light(
        s,
        mix(A.mx, D.x, f),
        mix(A.my, D.y, f),
        150,
        HOT,
        L * (0.85 + 0.15 * Math.sin(t * 50)),
      );
    },
  },
  'fire-blast': {
    duration: 2.2,
    sounds: [
      [0.1, 'charge'],
      [0.75, 'typeFire'],
      [0.8, 'explosion'],
    ],
    draw(t, s, A, D, dir) {
      dim(s, 0.55, 0.05, 0.4, 1.6, 2.1);
      const X = D.x,
        Y = D.y,
        c = span(t, 0.06, 0.48),
        fly = inn(span(t, 0.52, 0.8));
      s.a.x =
        dir * (-10 * c * (1 - span(t, 0.5, 0.56)) + 8 * Math.sin(Math.PI * span(t, 0.5, 0.8)));
      if (t < 0.52)
        for (let i = 0; i < 16; i++) {
          const a = (t * 2.4 + rnd(i)) % 1,
            q = rnd(i + 3) * TAU,
            r = 46 * (1 - a);
          s.front.spark.push([
            A.mx + dir * 8 + Math.cos(q) * r,
            A.my + Math.sin(q) * r,
            3 * a * c,
            'f',
          ]);
        }
      if (t < 0.8 && c > 0) {
        for (let j = 0; j < 9; j++) {
          const v = Math.max(0, fly - j * 0.035);
          F(
            s,
            mix(A.mx + dir * 8, X, v) + (rnd(j) - 0.5) * 6,
            mix(A.my, Y, v) + (rnd(j + 5) - 0.5) * 6,
            21 * c * (1 - j * 0.085),
            j * 0.08,
          );
          if (!fly) break;
        }
        light(s, mix(A.mx, X, fly), mix(A.my, Y, fly), 110, HOT, c);
      }
      const g = out(span(t, 0.8, 1.02)),
        end = span(t, 1.55, 1.95); // Five arms of fire
      if (g > 0 && end < 1)
        for (let k = 0; k < 5; k++) {
          const q = -Math.PI / 2 + (k * TAU) / 5;
          for (let j = 0; j < 9; j++) {
            const L = (8 + j * 10) * g + end * 22,
              w = Math.sin(t * 22 + j + k * 2) * 2.4;
            F(
              s,
              X + Math.cos(q) * L - Math.sin(q) * w,
              Y + Math.sin(q) * L * 0.92 + Math.cos(q) * w,
              (21 - j * 1.75 + 2 * Math.sin(t * 30 + j * 2 + k)) * (1 - end),
              0.12 + j * 0.05 + end * 0.5,
            );
          }
        }
      bang(s, 0.8, X, Y, { star: 0, ring: 100, shake: 6, flash: 0.6 });
      if (g) light(s, X, Y, 190, HOT, 1 - end);
      embers(s, 0.95, 1.7, X, Y + 30, 150, 110, 34);
      hurt(s, 0.8, 1.6, 8);
      smoke(s, 1.55, X, Y + 6, 7, 80, 46);
    },
  },
  'fire-punch': {
    duration: 1.55,
    sounds: [
      [0.1, 'typeFire'],
      [0.52, 'punch'],
    ],
    draw(t, s, A, D, dir) {
      dim(s, 0.35, 0.05, 0.3, 0.95, 1.3);
      const u = out(span(t, 0.16, 0.42)) * (1 - soft(span(t, 0.98, 1.32))),
        [x, y] = go(s, u, 18, 74);
      s.a.x -= dir * 12 * Math.sin(Math.PI * span(t, 0, 0.2));
      const p = inn(span(t, 0.34, 0.52)),
        k = span(t, 0.52, 0.6),
        off = span(t, 0.74, 0.92),
        X = mix(x + dir * 14, D.x - dir * 6, p),
        Y = mix(y - 4, D.y + 2, p),
        z = mix(11, 25, p) * (1 + 0.22 * Math.sin(Math.PI * k));
      if (t > 0.1 && off < 1) {
        for (let j = 0; j < 13; j++)
          F(
            s,
            X - dir * (4 + j * 4.4 * (0.4 + p)),
            Y + (rnd(j + Math.floor(t * 24)) - 0.5) * z * 1.5,
            z * (0.95 - j * 0.055) * (1 - off),
            0.2 + j * 0.055,
          );
        if (t > 0.3) s.front.fist.push([X, Y, z * (1 - off * 0.3), dir, 1 - off]);
        light(s, X, Y, 100, HOT, 1 - off);
      }
      bang(s, 0.52, D.x, D.y, { star: 62, ring: 74, shake: 7, flash: 0.35 });
      burst(s, 0.53, D.x, D.y, {
        n: 24,
        R: 100,
        size: 14,
        ang: dir > 0 ? 0 : Math.PI,
        open: 1.7,
        life: 0.5,
      });
      sparks(s, 0.53, D.x, D.y, { n: 24, R: 110, ang: dir > 0 ? 0 : Math.PI, open: 2.2 });
      hurt(s, 0.52, 1.05, 18);
      embers(s, 0.7, 1.1, D.x, D.y + 20, 60, 70, 12);
    },
  },
  'fire-fang': {
    duration: 1.6,
    sounds: [
      [0.1, 'typeFire'],
      [0.54, 'bite'],
    ],
    draw(t, s, A, D, dir) {
      dim(s, 0.45, 0.05, 0.3, 1.05, 1.45);
      go(s, out(span(t, 0.08, 0.34)) * (1 - soft(span(t, 1.05, 1.36))), 10, 82);
      const show = span(t, 0.16, 0.3),
        shut = inn(span(t, 0.4, 0.54)),
        again = Math.sin(Math.PI * span(t, 0.66, 0.86)),
        off = span(t, 0.95, 1.1),
        open = 1 - shut + 0.32 * again + (1 - show) * 0.4;
      if (show > 0 && off < 1) {
        for (const v of [-1, 1])
          for (let j = 0; j < 10; j++)
            F(
              s,
              D.x - 45 + j * 10,
              D.y + v * (22 + open * 46) + (rnd(j + Math.floor(t * 20)) - 0.5) * 7,
              (11 + 3 * Math.sin(t * 26 + j * 1.7)) * show * (1 - off),
              0.35 + 0.3 * rnd(j),
            );
        s.front.fang.push([D.x, D.y, 42, open, show * (1 - off)]);
        light(s, D.x, D.y, 120, HOT, show * (1 - off) * 0.7);
      }
      for (const [at0, k] of [
        [0.54, 1],
        [0.84, 0.7],
      ]) {
        bang(s, at0, D.x, D.y, {
          len: 0.3,
          star: 44 * k,
          ring: 62 * k,
          shake: 6 * k,
          flash: k > 0.9 ? 0.35 : 0,
        });
        burst(s, at0, D.x, D.y, { n: 16, R: 66 * k, size: 11, life: 0.4, seed: at0 * 100 });
        sparks(s, at0, D.x, D.y, { n: 16, R: 84 * k, seed: at0 * 50 });
      }
      hurt(s, 0.54, 1.1, 6);
      smoke(s, 1.05, D.x, D.y, 5, 50, 40);
    },
  },
  'blaze-kick': {
    duration: 1.7,
    sounds: [
      [0.1, 'typeFire'],
      [0.6, 'punch'],
    ],
    draw(t, s, A, D, dir) {
      dim(s, 0.4, 0.05, 0.3, 1.05, 1.45);
      const u = soft(span(t, 0.12, 0.46)),
        back = soft(span(t, 1, 1.38));
      go(s, u * (1 - back), 0, 60);
      s.a.y -= 58 * Math.sin(Math.PI * span(t, 0.12, 0.78)) + 26 * Math.sin(Math.PI * back);
      s.a.rot =
        dir * (-0.5 * Math.sin(Math.PI * span(t, 0.1, 0.5)) + TAU * soft(span(t, 0.44, 0.72)));
      const p = span(t, 0.46, 0.68),
        cx = D.x - dir * 14,
        cy = D.y - 2; // A sweep from top to bottom
      if (p > 0)
        for (let j = 0; j < 30; j++) {
          const v = j / 29,
            a = (p * 0.22 + Math.max(0, t - 0.68) - v * 0.22) / 0.42;
          if (v > p || a > 1) continue;
          const q = -2.5 + v * 3.7,
            R = 66 + a * 16,
            W = Math.sin(Math.PI * (v * 0.86 + 0.08));
          F(
            s,
            cx + dir * Math.cos(q) * R,
            cy + Math.sin(q) * R * 0.92,
            (6 + 15 * W) * (1 - a) ** 0.6,
            0.05 + a * 0.85,
          );
          if (j % 3 === 0)
            F(
              s,
              cx + dir * Math.cos(q) * (R - 13),
              cy + Math.sin(q) * (R - 13) * 0.92,
              9 * W * (1 - a),
              0.3 + a * 0.6,
            );
        }
      if (t > 0.2 && t < 0.5)
        for (let j = 0; j < 6; j++) {
          const [x, y] = at(s);
          F(s, x - dir * j * 7, y + 36 + j * 2, 10 - j, 0.2 + j * 0.1);
        }
      bang(s, 0.6, D.x, D.y, { star: 58, ring: 78, shake: 7, flash: 0.35 });
      sparks(s, 0.6, D.x, D.y, { n: 28, R: 110 });
      flames(s, D.x, D.foot, 110, 34, 22, 11, span(t, 0.68, 0.76) * (1 - span(t, 1.1, 1.4)), 7);
      light(s, D.x, D.y, 150, HOT, p * (1 - span(t, 0.9, 1.4)));
      hurt(s, 0.6, 1.2, 14);
    },
  },
  'flame-wheel': {
    duration: 1.95,
    sounds: [
      [0.1, 'typeFire'],
      [0.95, 'heavyBlow'],
    ],
    draw(t, s, A, D, dir) {
      dim(s, 0.42, 0.05, 0.4, 1.3, 1.7);
      const on = span(t, 0.06, 0.4),
        u = inn(span(t, 0.55, 0.95)),
        back = soft(span(t, 1, 1.45)),
        live = on * (1 - span(t, 0.97, 1.08));
      const [x, y, h] = go(s, u * (1 - back), 0, 34);
      s.a.y -= 40 * Math.sin(Math.PI * back);
      s.a.rot = dir * TAU * (t < 0.97 ? 3.4 * inn(span(t, 0.1, 0.97)) : 3.4 + 0.6 * back);
      const R = h * 0.5;
      if (live > 0) {
        for (let j = 0; j < 34; j++) {
          const q = (j / 34) * TAU + dir * t * 17,
            w = 0.5 + 0.5 * Math.sin(j * 2.1 + t * 20);
          F(
            s,
            x + Math.cos(q) * (R + w * 4),
            y + Math.sin(q) * (R + w * 4),
            (9 + 5 * w) * live,
            0.15 + 0.5 * w,
            'n',
            j % 2,
          );
        }
        for (let j = 0; j < 10; j++) {
          const q = (j / 10) * TAU - dir * t * 12;
          F(s, x + Math.cos(q) * (R + 13), y + Math.sin(q) * (R + 13), 6 * live, 0.7);
        }
        light(s, x, y, 130, HOT, live);
      }
      for (let i = 0; i < 11; i++) {
        const v = i / 10,
          t0 = 0.55 + 0.4 * Math.sqrt(v),
          e = span(t, t0, t0 + 0.08) * (1 - span(t, t0 + 0.25, t0 + 0.7));
        flames(s, mix(A.x, D.x, v), mix(A.foot, D.foot, v), 26, 26, 6, 9, e, i * 13);
      }
      bang(s, 0.95, D.x, D.y, { star: 56, ring: 84, shake: 7, flash: 0.4 });
      burst(s, 0.95, D.x, D.y, { n: 30, R: 88, size: 14 });
      sparks(s, 0.95, D.x, D.y, { n: 24, R: 110 });
      hurt(s, 0.95, 1.5, 15);
    },
  },
  'flame-charge': {
    duration: 1.95,
    sounds: [
      [0.1, 'typeFire'],
      [0.78, 'heavyBlow'],
    ],
    draw(t, s, A, D, dir) {
      dim(s, 0.3, 0.05, 0.5, 1, 1.4);
      const far = (D.x + dir * 190 - A.x) / (D.x - dir * 58 - A.x);
      for (const [i, t0] of [0.08, 0.24, 0.4].entries()) {
        s.a.y -= (7 + i * 4) * Math.sin(Math.PI * span(t, t0, t0 + 0.13));
        smoke(s, t0 + 0.1, A.x - dir * 14, A.foot - 4, 5, 70, 16, 0, 6 + i * 2);
        burst(s, t0 + 0.12, A.x, A.foot - 6, {
          n: 6 + i * 5,
          R: 40 + i * 10,
          size: 7 + i * 2,
          life: 0.34,
          lift: 30,
          seed: i * 30,
          ang: -Math.PI / 2,
          open: 2.8,
        });
      }
      const u = inn(span(t, 0.6, 0.86)),
        home = soft(span(t, 1.08, 1.4)),
        dash = t > 0.58 && t < 0.92;
      if (t < 1) {
        if (u > 0) {
          const S = (v: number) => {
            const o = {
              x: (D.x - dir * 58 - A.x) * v * far,
              y: (D.foot - A.foot) * Math.min(1, v * far),
              s: mix(1, D.h / A.h, Math.min(1, v * far)),
            };
            return o;
          };
          Object.assign(s.a, S(u));
          for (let j = 1; j < 5; j++)
            s.ghost.push({
              ...S(Math.max(0, u - j * 0.09)),
              op: 0.5 - j * 0.1,
              tint: ['#ff8f1f', 0.9],
            });
        }
      } else {
        s.a.x = -dir * 170 * (1 - home);
        s.a.y = 0;
      }
      if (dash) {
        const [x, y, h] = at(s);
        for (let j = 0; j < 30; j++) {
          const v = j / 29,
            q = (rnd(j + Math.floor(t * 30)) - 0.5) * 2;
          F(
            s,
            x + dir * (h * 0.5 - v * 120),
            y + q * h * 0.5 * Math.sqrt(v * 1.2) * 0.9,
            (6 + 13 * Math.sin(Math.PI * Math.min(1, v * 1.3 + 0.1))) * (1 - v * 0.5),
            0.1 + v * 0.8,
          );
        }
        light(s, x, y, 140, HOT, 1);
        for (let j = 0; j < 7; j++)
          s.front.streak.push([
            x - dir * 60,
            y - 50 + j * 16,
            x - dir * (130 + 50 * rnd(j)),
            y - 50 + j * 16,
            0.7,
          ]);
      }
      bang(s, 0.78, D.x, D.y, { star: 54, ring: 80, shake: 8, flash: 0.35 });
      burst(s, 0.78, D.x, D.y, { n: 24, R: 96, size: 13, ang: dir > 0 ? 0 : Math.PI, open: 2 });
      sparks(s, 0.78, D.x, D.y, { n: 24, R: 120, ang: dir > 0 ? 0 : Math.PI, open: 2.4 });
      hurt(s, 0.78, 1.3, 18);
      for (let i = 0; i < 12; i++) {
        const a = (t - 1.36 - i * 0.02) / 0.34;
        if (a > 0 && a < 1) {
          const X = A.x + (rnd(i) - 0.5) * 110,
            Y = A.foot - 10 - a * 100;
          s.front.streak.push([X, Y, X, Y - 22, 1 - a, i % 2 ? '#5ec8ff' : '#ffffff']);
        }
      }
      light(s, A.x, A.y, 100, '90,200,255', 0.7 * Math.sin(Math.PI * span(t, 1.38, 1.85)));
    },
  },
  'flare-blitz': {
    duration: 2.6,
    sounds: [
      [0.1, 'charge'],
      [0.9, 'typeFire'],
      [1.16, 'explosion'],
    ],
    draw(t, s, A, D, dir) {
      dim(s, 0.68, 0.05, 0.6, 1.75, 2.3);
      const c = span(t, 0.05, 0.8),
        hot = span(t, 0.45, 0.8),
        u = inn(span(t, 0.92, 1.16)),
        back = soft(span(t, 1.24, 1.68)),
        live = c * (1 - span(t, 1.16, 1.24));
      go(s, u * (1 - back), 0, 30);
      s.a.y -=
        16 * soft(span(t, 0.3, 0.85)) * (1 - span(t, 0.92, 1.16)) + 52 * Math.sin(Math.PI * back);
      s.a.x -= dir * 14 * Math.sin(Math.PI * span(t, 0.7, 1));
      if (back && back < 1) s.a.rot = -dir * 0.5 * Math.sin(Math.PI * back);
      const [x, y, h] = at(s);
      if (live > 0) {
        s.a.tint = [hot > 0.5 ? '#c8f0ff' : '#ff8f1f', 0.55 * live];
        const p = hot > 0.5 ? 'b' : 'n';
        flames(s, x, y + h * 0.5, h * 1.3, h * 1.7, 50, 19, live * (0.6 + 0.4 * hot), 3, p, 1);
        flames(s, x, y + h * 0.52, h * 1.1, h * 0.7, 18, 11, live, 60, p);
        light(s, x, y, 170, hot > 0.5 ? '120,190,255' : HOT, live);
      }
      if (t < 0.8)
        for (let i = 0; i < 22; i++) {
          const a = (t * 1.9 + rnd(i)) % 1,
            q = rnd(i + 8) * TAU,
            r = 110 * (1 - a);
          s.front.spark.push([
            x + Math.cos(q) * r,
            y + Math.sin(q) * r * 0.8,
            3 * a * c,
            hot > 0.5 ? 'b' : 'f',
          ]);
        }
      if (u > 0 && t < 1.55)
        for (let j = 0; j < 26; j++) {
          const v = j / 25,
            t0 = 0.92 + 0.24 * Math.sqrt(v),
            a = (t - t0) / 0.42;
          if (a > 0 && a < 1)
            F(
              s,
              mix(A.x, D.x - dir * 24, v) + (rnd(j) - 0.5) * 20,
              mix(A.y, D.y, v) + (rnd(j + 9) - 0.5) * 40 - a * 16,
              21 * (1 - a),
              0.1 + a * 0.8,
              j % 3 ? 'n' : 'b',
            );
        }
      bang(s, 1.16, D.x, D.y, {
        len: 0.55,
        star: 84,
        ring: 130,
        shake: 10,
        flash: 0.7,
        light: '255,220,190',
      });
      if (t > 1.22 && t < 1.7)
        s.front.ring.push([
          D.x,
          D.foot - 4,
          20 + 130 * out(span(t, 1.22, 1.7)),
          0.3,
          1 - span(t, 1.22, 1.7),
          'b',
        ]);
      burst(s, 1.16, D.x, D.y, { n: 46, R: 128, size: 21, life: 0.75, lift: 34 });
      burst(s, 1.18, D.x, D.y, { n: 18, R: 64, size: 17, life: 0.5, p: 'b', seed: 70 });
      sparks(s, 1.16, D.x, D.y, { n: 40, R: 170, life: 0.8 });
      hurt(s, 1.16, 1.9, 20);
      if (t > 1.2) s.back.scorch.push([D.x, D.foot - 6, 66, 1 - span(t, 1.9, 2.4)]);
      flames(s, D.x, D.foot, 130, 44, 22, 12, span(t, 1.3, 1.4) * (1 - span(t, 1.8, 2.3)), 200);
      smoke(s, 1.5, D.x, D.y, 9, 110, 60, 1, 9);
      if (t > 1.86 && t < 2.3) {
        s.a.hit = Math.floor((t - 1.86) * 12) % 2 ? 0.6 : 0;
        s.a.x += Math.sin(t * 80) * 2.5;
      }
      sparks(s, 1.86, A.x, A.y, { n: 16, R: 66, c: 'r' }); // The recoil
    },
  },
  'fire-spin': {
    duration: 2.2,
    sounds: [
      [0.1, 'typeFire'],
      [0.54, 'impact'],
      [1.1, 'typeFire'],
    ],
    draw(t, s, A, D, dir) {
      dim(s, 0.45, 0.05, 0.4, 1.7, 2.1);
      const c = span(t, 0.08, 0.45),
        fly = soft(span(t, 0.5, 0.82)),
        up = out(span(t, 0.8, 1.15)),
        end = span(t, 1.72, 2.05),
        x = mix(A.mx + dir * 14, D.x, fly),
        y = mix(A.my, D.foot - 22, fly);
      if (t < 0.84)
        for (let j = 0; j < 18; j++) {
          const q = (j / 18) * TAU - dir * t * 15,
            R = mix(24, 44, fly) * c;
          F(
            s,
            x + Math.cos(q) * R,
            y + Math.sin(q) * R * mix(0.8, 0.32, fly),
            (7 + 3 * Math.sin(j * 2 + t * 20)) * c,
            0.2 + (0.4 * (j % 3)) / 3,
            'n',
            Math.sin(q) < 0 ? 1 : 0,
          );
        }
      if (up > 0 && end < 1)
        for (let j = 0; j < 84; j++) {
          const v = j / 83,
            q = v * TAU * 2.6 - dir * t * 14,
            R = mix(34, 64, v) * (1 + end * 0.5) * D.k ** 0.5,
            z = Math.sin(q);
          if (v > up + 0.02) break;
          F(
            s,
            D.x + Math.cos(q) * R,
            D.foot - 6 - v * D.h * 1.18 * up + z * R * 0.26,
            (6 + 3 * Math.sin(Math.PI * v) + 2 * z) * (1 - end),
            0.15 + 0.3 * v + end * 0.4,
            'n',
            z < 0 ? 1 : 0,
          );
        }
      light(s, x, up ? D.y : y, 150, HOT, c * (1 - end));
      embers(s, 0.9, 1.8, D.x, D.foot, 130, 150, 40);
      if (t > 0.86 && t < 1.8) {
        s.d.x = Math.sin(t * 40) * 4;
        s.d.hit = Math.floor(t * 10) % 2 ? 0.35 : 0;
      }
      if (t > 0.82 && t < 1) s.shake = 3;
    },
  },
  'heat-wave': {
    duration: 2.05,
    sounds: [
      [0.1, 'typeFire'],
      [0.7, 'typeFire'],
      [1.06, 'impact'],
    ],
    draw(t, s, A, D, dir) {
      const on = span(t, 0.1, 0.4) * (1 - span(t, 1.5, 1.95)),
        f = span(t, 0.3, 0.78);
      dim(s, 0.22, 0.05, 0.3, 1.5, 1.95);
      s.wash = ['255,96,20', 0.24 * on];
      s.wobble = 3.4 * on;
      s.a.x = -dir * 10 * Math.sin(Math.PI * span(t, 0.05, 0.36));
      s.glow = 0.28;
      for (let i = 0; i < 7; i++) {
        const t0 = 0.28 + i * 0.05,
          a = span(t, t0, t0 + 0.5),
          z = span(t, t0 + 0.55, t0 + 1.05),
          y0 = (26 + i * 32 + 8 * rnd(i)) * (s.h / 238),
          X0 = dir > 0 ? -20 : s.w + 20,
          P: Point[] = [];
        if (a <= 0 || z >= 1) continue;
        for (let k = 0; k <= 26; k++) {
          const v = mix(z, a, k / 26);
          P.push([
            X0 + dir * v * (s.w + 48),
            y0 + Math.sin(v * 13 - t * 9 + i * 1.9) * (8 + 3 * (i % 3)),
          ]);
        }
        (i % 2 ? s.back : s.front).band.push([
          P,
          (4.5 + 3 * rnd(i + 3)) * Math.min(1, (1 - z) * 2),
        ]);
      }
      for (let i = 0; i < 70; i++) {
        const a = (t - 0.25 - rnd(i) * 1.05) / 0.55;
        if (a > 0 && a < 1)
          s.front.spark.push([
            (dir > 0 ? -10 : s.w + 10) + dir * a * (s.w + 48),
            rnd(i + 20) * (s.h - 6) + Math.sin(a * 9 + i) * 9,
            3.2 * Math.sin(Math.PI * a),
            i % 3 ? 'f' : 'r',
          ]);
      }
      for (let i = 0; i < 16; i++) {
        const a = (t - 0.55 - i * 0.05) / 0.45;
        F(
          s,
          D.x - dir * 40 + dir * a * 90,
          D.y + (rnd(i) - 0.5) * 100,
          12 * Math.sin(Math.PI * cl(a)),
          0.3 + a * 0.6,
        );
      }
      light(s, mix(A.x, D.x, f), s.h / 2, 230, HOT, on * 0.8);
      if (t > 0.62 && t < 1.55) {
        s.d.x = dir * (13 * Math.sin(Math.PI * span(t, 0.62, 1.55)) + Math.sin(t * 60) * 2.2);
        s.d.hit = Math.floor(t * 10) % 2 ? 0.45 : 0;
      }
    },
  },
  incinerate: {
    duration: 1.9,
    sounds: [
      [0.1, 'typeFire'],
      [0.5, 'explosion'],
    ],
    draw(t, s, A, D, dir) {
      dim(s, 0.42, 0.05, 0.3, 1.15, 1.6);
      const u = span(t, 0.14, 0.5),
        P = (v: number): Point => [
          mix(A.mx, D.x, v),
          mix(A.my, D.foot - 6, v) - Math.sin(v * Math.PI) * 74,
        ];
      s.a.y = -7 * Math.sin(Math.PI * span(t, 0.04, 0.26));
      if (u > 0 && u < 1) {
        for (let j = 0; j < 8; j++)
          if (u - j * 0.035 > 0) F(s, ...P(u - j * 0.035), 11 - j * 1.2, j * 0.11);
        light(s, ...P(u), 80, HOT, 0.9);
      }
      const e = out(span(t, 0.5, 0.64)) * (1 - span(t, 0.98, 1.18));
      if (e > 0) {
        flames(s, D.x, D.foot, 74 * D.k, 215, 58, 21, e, 11);
        flames(s, D.x, D.foot, 40 * D.k, 200, 22, 13, e, 90, 'w');
        s.back.scorch.push([D.x, D.foot - 4, 60 * e, 1]);
        light(s, D.x, D.y, 170, HOT, e);
      }
      bang(s, 0.5, D.x, D.foot - 8, { star: 0, ring: 0, shake: 6 });
      if (t > 0.5 && t < 0.85)
        s.front.ring.push([
          D.x,
          D.foot - 4,
          20 + 80 * out(span(t, 0.5, 0.85)),
          0.28,
          1 - span(t, 0.5, 0.85),
          'f',
        ]);
      hurt(s, 0.54, 1.02, 0);
      s.d.tint = ['#2c2a3e', 0.72 * span(t, 0.8, 1) * (1 - span(t, 1.35, 1.75))];
      for (let i = 0; i < 34; i++) {
        const a = (t - 0.98 - i * 0.012) / (0.5 + 0.35 * rnd(i));
        if (a > 0 && a < 1)
          s.front.spark.push([
            D.x + (rnd(i + 2) - 0.5) * 100 + Math.sin(a * 5 + i) * 8,
            D.y - 62 + a * 100,
            3 * (1 - a * 0.6),
            'k',
          ]);
      }
      smoke(s, 1, D.x, D.y - 6, 6, 56, 46);
    },
  },
  'lava-plume': {
    duration: 2.35,
    sounds: [
      [0.1, 'quake'],
      [0.5, 'typeFire'],
      [0.8, 'explosion'],
    ],
    draw(t, s, A, D, dir) {
      dim(s, 0.5, 0.05, 0.5, 1.7, 2.2);
      const top = A.foot - A.h * 0.8,
        tall = cl(top / 135, 0.45, 1),
        q = span(t, 0.05, 0.5);
      if (t < 0.52) {
        s.shake = 2.6 * q;
        s.a.x = Math.sin(t * 90) * 2 * q;
        s.a.tint = ['#ee4a24', 0.45 * q];
      }
      s.back.scorch.push([A.x, A.foot - 6, 70 * out(q), 1 - span(t, 1.7, 2.2)]);
      for (let i = 0; i < 64; i++) {
        const a = (t - 0.5 - rnd(i) * 0.55) / (0.75 + 0.3 * rnd(i + 3));
        if (a <= 0 || a >= 1) continue;
        const v = (rnd(i + 7) - 0.5) * 190;
        F(
          s,
          A.x + v * a,
          top - tall * (185 + 90 * rnd(i + 11)) * a * (1 - a * 0.92) + 30 * a,
          14 * (1 - a) ** 0.6,
          0.1 + a * 0.8,
          'n',
          i % 3 === 0 ? 1 : 0,
        );
      }
      for (let i = 0; i < 13; i++) {
        const a = (t - 0.55 - i * 0.07) / 0.85;
        if (a > 0 && a < 1)
          s.back.smoke.push([
            A.x + (rnd(i) - 0.5) * 90 * (0.4 + a),
            top - 10 - a * 120,
            12 + a * 20,
            (1 - a) * 0.95,
            1,
          ]);
      }
      for (let i = 0; i < 7; i++) {
        const t0 = 0.56 + i * 0.075,
          u = (t - t0) / 0.5,
          X = D.x + (rnd(i + 40) - 0.5) * 104,
          Y = D.y + 34 - 44 * rnd(i + 45),
          P = (v: number): Point => [
            mix(A.x, X, v),
            mix(top, Y, v) - Math.sin(v * Math.PI) * tall * (76 + 34 * rnd(i)),
          ];
        if (u > 0 && u < 1) {
          for (let j = 1; j < 7; j++)
            if (u - j * 0.035 > 0) F(s, ...P(u - j * 0.035), 10 - j * 1.2, j * 0.13);
          s.front.rock.push([...P(u), 8 + 3 * rnd(i + 2), u * 8]);
        }
        burst(s, t0 + 0.5, X, Y, { n: 10, R: 40, size: 11, life: 0.42, seed: i * 17 });
        sparks(s, t0 + 0.5, X, Y, { n: 7, R: 56, c: 'r', seed: i * 5 });
        if (u > 1 && u < 1.3) s.shake = Math.max(s.shake, (4 * (1.3 - u)) / 0.3);
      }
      const e = span(t, 0.5, 0.6) * (1 - span(t, 1.3, 1.8));
      light(s, A.x, top, 190, HOT, e);
      light(s, D.x, D.y, 130, HOT, span(t, 1.05, 1.2) * (1 - span(t, 1.6, 2)));
      if (t > 0.5 && t < 0.62) s.shake = 6;
      hurt(s, 1.06, 1.75, 6);
    },
  },
  inferno: {
    duration: 2.6,
    sounds: [
      [0.1, 'typeFire'],
      [0.6, 'charge'],
      [1.02, 'explosion'],
      [1.4, 'typeFire'],
    ],
    draw(t, s, A, D, dir) {
      dim(s, 0.75, 0.05, 0.6, 2, 2.5);
      s.wash = ['150,10,30', 0.24 * span(t, 0.1, 0.7) * (1 - span(t, 2, 2.5))];
      const c = span(t, 0.12, 0.5),
        close = soft(span(t, 0.6, 1.02)),
        R = mix(128, 38, close),
        big = out(span(t, 1.02, 1.2)) * (1 - span(t, 1.9, 2.3));
      s.a.y = -8 * soft(span(t, 0.05, 0.4)) * (1 - span(t, 1, 1.2));
      s.back.scorch.push([D.x, D.foot - 6, 118 * out(c), 0.9 * (1 - span(t, 2.1, 2.5))]);
      if (t < 1.08)
        for (let j = 0; j < 22; j++) {
          const q = (j / 22) * TAU + t * 1.6,
            lit = span(t, 0.14 + j * 0.014, 0.3 + j * 0.014),
            z = Math.sin(q);
          flames(
            s,
            D.x + Math.cos(q) * R,
            D.foot - 6 + z * R * 0.27,
            15,
            48 + 34 * close,
            5,
            11.5 + z * 2,
            lit,
            j * 19,
            'n',
            z < 0 ? 1 : 0,
          );
        }
      if (big > 0) {
        flames(s, D.x, D.foot + 4, 215, 235, 60, 27, big, 500, 'n', 1);
        flames(s, D.x, D.foot + 6, 150, 190, 34, 19, big, 700);
        flames(s, D.x, D.foot + 4, 66, 160, 14, 14, big, 900, 'w', 1);
      }
      bang(s, 1.02, D.x, D.y, { len: 0.5, star: 0, ring: 150, shake: 9, flash: 0.55 });
      if (t > 1.3 && t < 2) s.shake = 2.4;
      light(s, D.x, D.y, 230, '255,90,30', Math.max(c * 0.5 * (1 - span(t, 2, 2.5)), big));
      embers(s, 1.05, 2, D.x, D.foot, 220, 190, 60);
      s.d.tint = ['#a81f3a', 0.45 * big];
      hurt(s, 1.02, 2, 0);
      smoke(s, 1.58, D.x, D.y, 9, 120, 60, 1, 10);
    },
  },
  overheat: {
    duration: 2.6,
    sounds: [
      [0.05, 'charge'],
      [0.95, 'typeFire'],
      [1.0, 'explosion'],
    ],
    draw(t, s, A, D, dir) {
      dim(s, 0.7, 0.05, 0.6, 1.6, 2.1);
      s.glow = 0.16;
      const c = span(t, 0.05, 0.78),
        on = span(t, 0.84, 0.92) * (1 - span(t, 1.42, 1.6)),
        reach = out(span(t, 0.84, 1.02));
      s.wobble = 2.6 * c * (1 - span(t, 1.5, 1.9));
      if (t < 0.84) {
        s.a.x = Math.sin(t * 85) * 2.6 * c;
        s.a.tint = [c > 0.7 ? '#fffce0' : '#ff8f1f', 0.2 + 0.6 * c];
        for (let i = 0; i < 4; i++) {
          const a = (t * 1.7 + i / 4) % 1;
          s.front.ring.push([A.x, A.y, 118 * (1 - a), 0.9, a * c * 0.8, 'f']);
        }
        flames(s, A.x, A.foot, 130, 100, 24, 12, c, 40, 'n', 1);
        light(s, A.x, A.y, 180, '255,170,80', c);
      } else {
        s.a.x = -dir * 9 * on;
        s.a.tint = [
          on > 0.1 ? '#ffd447' : '#565a70',
          on > 0.1 ? 0.5 * on : 0.55 * (1 - span(t, 2.1, 2.5)),
        ];
      }
      if (on > 0) {
        const X1 = D.x + dir * 150,
          k = (D.y - A.my) / (D.x - A.mx),
          Y1 = A.my + k * (X1 - A.mx);
        for (let i = 0; i < 74; i++) {
          const u = (i / 74 + t * 2.6) % 1;
          if (u > reach) continue;
          F(
            s,
            mix(A.mx, X1, u),
            mix(A.my, Y1, u) + (rnd(i) - 0.5) * mix(8, 44, u),
            mix(14, 33, Math.sqrt(u)) * on * (0.8 + 0.35 * rnd(i + 6)),
            0.05 + 0.3 * rnd(i + 9),
            i % 4 ? 'w' : 'n',
          );
        }
        light(s, D.x, D.y, 240, '255,200,120', on);
        light(s, A.mx, A.my, 140, '255,220,160', on);
        s.shake = 5 * on;
      }
      if (t > 0.95 && t < 1.25) s.flash = 0.5 * (1 - (t - 0.95) / 0.1);
      burst(s, 1.4, D.x, D.y, { n: 30, R: 110, size: 17, life: 0.6 });
      sparks(s, 1, D.x, D.y, { n: 34, R: 160, life: 0.7 });
      embers(s, 1.1, 1.8, D.x, D.y + 30, 160, 130, 34);
      hurt(s, 0.96, 1.75, 16);
      for (let i = 0; i < 9; i++) {
        const a = (t - 1.6 - i * 0.08) / 0.6;
        if (a > 0 && a < 1)
          s.front.smoke.push([A.x + (rnd(i) - 0.5) * 80, A.y - 20 - a * 66, 6 + a * 11, 1 - a]);
      }
      if (t > 1.65) s.a.y = 3 * Math.sin(Math.PI * span(t, 1.65, 2.5)); // It ends up worn out
    },
  },
  'sunny-day': {
    duration: 2.3,
    sounds: [
      [0.1, 'typeFire'],
      [0.8, 'statRise'],
    ],
    draw(t, s, A, D, dir) {
      const up = out(span(t, 0.15, 0.8)),
        on = span(t, 0.3, 0.9) * (1 - span(t, 1.95, 2.3)),
        y = mix(-60, 50 * (s.h / 238), up) - 70 * inn(span(t, 1.95, 2.3));
      s.a.y = -12 * Math.sin(Math.PI * span(t, 0.02, 0.34));
      s.glow = 0.3;
      s.wash = ['255,190,70', 0.3 * on, 'soft-light'];
      s.front.sun.push([s.w / 2, y, 30 + 2.5 * Math.sin(t * 6), 1, t * 0.9]);
      light(s, s.w / 2, y, 300, '255,205,90', on * 0.42);
      light(s, s.w / 2, y, 95, '255,235,170', on * 0.5);
      for (let i = 0; i < 7; i++) {
        const q = 0.35 + i * 0.4 + Math.sin(t * 0.8 + i) * 0.05,
          a = on * (0.4 + 0.25 * Math.sin(t * 3 + i * 2));
        for (let k = 0; k < 7; k++) {
          const L = 70 + k * 30,
            w = 24 + k * 13;
          light(s, s.w / 2 + Math.cos(q) * L, y + Math.sin(q) * L, w, '255,205,90', a * 0.2);
        }
      }
      for (let i = 0; i < 44; i++) {
        const a = (t - 0.6 - rnd(i) * 1.1) / 0.6;
        if (a > 0 && a < 1)
          s.front.spark.push([
            rnd(i + 3) * s.w,
            s.h - 6 - rnd(i + 8) * 90 - a * 34,
            3.4 * Math.sin(Math.PI * a),
            'e',
          ]);
      }
      if (t > 0.78 && t < 1.25) {
        const h = span(t, 0.78, 1.25);
        s.front.ring.push([s.w / 2, y, 34 + 150 * out(h), 1, 1 - h, 'e']);
      }
      s.a.tint = ['#ffd447', 0.16 * on];
      s.d.tint = ['#ffd447', 0.16 * on];
    },
  },
  'will-o-wisp': {
    duration: 2.4,
    sounds: [
      [0.1, 'typeFire'],
      [0.6, 'typeGhost'],
      [1.4, 'typeFire'],
    ],
    draw(t, s, A, D, dir) {
      dim(s, 0.62, 0.05, 0.5, 1.85, 2.3);
      const V = '150,90,255';
      s.a.y = -5 * Math.sin(Math.PI * span(t, 0.1, 0.7));
      for (let i = 0; i < 6; i++) {
        const born = span(t, 0.08 + i * 0.06, 0.24 + i * 0.06),
          t0 = 0.66 + i * 0.07,
          end = inn(span(t, 1.42, 1.66));
        if (born <= 0 || end >= 1) continue;
        const P = (d: number): [x: number, y: number, z: number] => {
          const T = t - d,
            v = soft(span(T, t0, t0 + 0.55)),
            q = (i / 6) * TAU + dir * T * 4.2,
            Ra = 66 * (1 - v),
            Rd = 62 * v * (1 - inn(span(T, 1.42, 1.66)));
          return [
            mix(A.x, D.x, v) + Math.cos(q) * (Ra + Rd),
            mix(A.y - 8, D.y, v) +
              Math.sin(q) * (Ra * 0.5 + Rd * 0.62) +
              Math.sin(v * Math.PI * 3 + i) * 18 * Math.sin(Math.PI * v),
            Math.sin(q),
          ];
        };
        for (let j = 0; j < 7; j++) {
          const [x, y, z] = P(j * 0.026);
          F(
            s,
            x,
            y - j * 3.4,
            (10.5 - j * 1.25 + 1.5 * Math.sin(t * 18 + i * 2)) * born,
            0.1 + j * 0.11,
            'v',
            z < -0.1 ? 1 : 0,
          );
        }
        const [x, y] = P(0);
        light(s, x, y, 58, V, 0.75 * born);
      }
      embers(s, 0.3, 1.6, mix(A.x, D.x, span(t, 0.7, 1.2)), s.h * (170 / 238), 160, 90, 26, 'v');
      burst(s, 1.64, D.x, D.y, { n: 28, R: 74, size: 14, life: 0.55, p: 'v', lift: 40 });
      bang(s, 1.64, D.x, D.y, { star: 0, ring: 78, c: 'v', shake: 3, light: V });
      flames(s, D.x, D.foot, 84, 84, 18, 9, span(t, 1.68, 1.78) * (1 - span(t, 1.95, 2.3)), 5, 'v');
      s.d.tint = ['#9a5bff', 0.5 * span(t, 1.6, 1.7) * (1 - span(t, 1.95, 2.35))];
      if (t > 1.64 && t < 2.1) s.d.x = Math.sin(t * 70) * 2.2;
    },
  },
  // Every turn it holds the other one
  'fire-spin:n': ofPieces(
    1.1,
    7739,
    [
      [0.0, 'typeFire'],
      [0.35, 'damage'],
    ],
    () => {
      K.dk(0.25);
      K.tornado('n', { t0: -0.3, t1: 1, R0: 34, R1: 58, turns: 2.2, n: 60, r: 6.5 });
      K.blink(0.35, 0.85, 3);
    },
  ),
  'fire-spin:free': trapFree,
};

export default MOVES;
