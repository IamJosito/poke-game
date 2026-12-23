// Makes the sounds of the items the Pokémon hold, one file for each sound pack, by synthesis alone:
//   node scripts/held-item-sounds.mjs [folder]
// It needs `ffmpeg` in the PATH to write the MP3 files, as the other effects are. Each pack has an
// instrument of its own: chip waves in Aventura, struck wood and glass in Calma, and detuned saws in Neón.
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RATE = 44_100;
const TAU = Math.PI * 2;
const PACKS = fileURLToPath(new URL('../frontend/public/assets/sound', import.meta.url));

/** The same noise each time, so the files only change when the code does */
function randomOf(seed) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 31 - 1;
  };
}

const silence = (seconds) => new Float32Array(Math.ceil(seconds * RATE));

/** Adds to `out`, from second `at` on, what `wave(t, k)` gives; `k` goes from 0 to 1 */
function add(out, at, seconds, wave) {
  const start = Math.round(at * RATE);
  const length = Math.min(Math.round(seconds * RATE), out.length - start);
  for (let i = 0; i < length; i++) {
    out[start + i] += wave(i / RATE, i / length);
  }
}

/** Rises in `attack` seconds, falls by 60 dB in `decay` and ends without a click */
const pluck = (t, k, attack, decay) =>
  Math.min(1, t / attack) * 10 ** ((-3 * t) / decay) * Math.min(1, (1 - k) * 20);

/** From one pitch to another, as the ear hears it */
const slide = (from, to, k) => from * (to / from) ** k;

/** Keeps the phase of a pitch that moves */
function phaser() {
  let phase = 0;
  return (frequency) => {
    phase += frequency / RATE;
    return phase;
  };
}

const pulse = (phase, duty) => (phase % 1 < duty ? 1 : -1) + 1 - 2 * duty;
const triangle = (phase) => 1 - 4 * Math.abs((phase % 1) - 0.5);
const saw = (phase) => 2 * (phase % 1) - 1;

/** A filter whose frequency may move: the low, band and high parts of a signal */
function filter(resonance = 0.7) {
  let low = 0;
  let band = 0;
  return (input, frequency) => {
    const f = 2 * Math.sin((Math.PI * Math.min(frequency, RATE / 6.5)) / RATE);
    let high = 0;
    // Twice for each sample, so it is steady at high frequencies
    for (let turn = 0; turn < 2; turn++) {
      low += (f / 2) * band;
      high = input - low - band / resonance;
      band += (f / 2) * high;
    }
    return { low, band, high };
  };
}

/** Repeats what sounds, each time softer and duller */
function echo(input, delay, level, dull) {
  const out = Float32Array.from(input);
  const step = Math.round(delay * RATE);
  let smooth = 0;
  for (let i = step; i < out.length; i++) {
    smooth += (out[i - step] - smooth) * dull;
    out[i] += smooth * level;
  }
  return out;
}

/** A small room: four echoes that feed themselves, of lengths that never meet */
function room(input, seconds, level, dull) {
  const wet = new Float32Array(input.length);
  for (const delay of [0.0297, 0.0371, 0.0411, 0.0437]) {
    const step = Math.round(delay * RATE);
    const feedback = 10 ** ((-3 * delay) / seconds);
    const line = new Float32Array(input.length);
    let smooth = 0;
    for (let i = 0; i < input.length; i++) {
      const back = i >= step ? line[i - step] : 0;
      smooth += (back - smooth) * dull;
      line[i] = input[i] + smooth * feedback;
      wet[i] += back / 4;
    }
  }
  return input.map((sample, i) => sample + wet[i] * level);
}

/** Noise of an old console: it holds each value for a while, so it has a pitch */
function chipNoise(seed) {
  const random = randomOf(seed);
  let left = 0;
  let value = 0;
  return (frequency) => {
    left -= frequency / RATE;
    if (left <= 0) {
      left += 1;
      value = Math.sign(random());
    }
    return value;
  };
}

// ── Aventura: the chip of a handheld, with its echo ───────────────────────────────────────────

function chipNote(out, at, seconds, from, to, { duty = 0.25, level = 0.5, decay = 0.3 } = {}) {
  const phase = phaser();
  const under = phaser();
  add(out, at, seconds, (t, k) => {
    const pitch = slide(from, to, Math.min(1, k * 3));
    const body = 0.62 * pulse(phase(pitch), duty) + 0.5 * triangle(under(pitch / 2));
    return level * body * pluck(t, k, 0.001, decay);
  });
}

function chipHit(out, at, seconds, from, to, { level = 0.5, decay = 0.05, seed = 1 } = {}) {
  const noise = chipNoise(seed);
  add(out, at, seconds, (t, k) => level * noise(slide(from, to, k)) * pluck(t, k, 0.0005, decay));
}

const chipSpace = (out) => room(echo(out, 0.19, 0.2, 0.5), 0.5, 0.14, 0.45);

const aventura = {
  // A latch and three notes that climb: E5, A5, E6
  equip() {
    const out = silence(0.95);
    chipHit(out, 0, 0.03, 9000, 3000, { level: 0.35, seed: 3 });
    chipNote(out, 0.004, 0.07, 659, 659, { decay: 0.16 });
    chipNote(out, 0.066, 0.07, 880, 880, { decay: 0.16 });
    chipNote(out, 0.128, 0.26, 1319, 1319, { decay: 0.3 });
    return chipSpace(out);
  },
  // The same notes on the way down, and the latch at the end
  unequip() {
    const out = silence(0.95);
    chipNote(out, 0, 0.07, 1319, 1319, { decay: 0.16 });
    chipNote(out, 0.062, 0.07, 880, 880, { decay: 0.16 });
    chipNote(out, 0.124, 0.24, 659, 587, { decay: 0.26, duty: 0.5 });
    chipHit(out, 0.128, 0.035, 5000, 1500, { level: 0.3, seed: 5 });
    return chipSpace(out);
  },
  // «Ti-ding!»: the same note twice, the second one a fifth over and trembling
  itemUse() {
    const out = silence(0.95);
    chipNote(out, 0, 0.055, 988, 988, { duty: 0.125, decay: 0.12 });
    const phase = phaser();
    const fifth = phaser();
    add(out, 0.075, 0.55, (t, k) => {
      const tremble = 1 + 0.012 * Math.sin(TAU * 17 * t);
      const body = pulse(phase(1480 * tremble), 0.125) + 0.6 * pulse(fifth(2217 * tremble), 0.5);
      return 0.42 * body * pluck(t, k, 0.001, 0.55);
    });
    return chipSpace(out);
  },
  // Two chews, the first one harder, and the jaw under them
  berryBite() {
    const out = silence(0.62);
    const jaw = phaser();
    chipHit(out, 0, 0.022, 11000, 7000, { level: 0.8, decay: 0.03, seed: 7 });
    chipHit(out, 0.018, 0.075, 5200, 1300, { level: 0.75, decay: 0.1, seed: 11 });
    add(
      out,
      0.006,
      0.09,
      (t, k) => 0.8 * triangle(jaw(slide(300, 95, k))) * pluck(t, k, 0.002, 0.14),
    );
    chipHit(out, 0.135, 0.018, 9000, 6000, { level: 0.45, decay: 0.03, seed: 13 });
    chipHit(out, 0.15, 0.07, 3600, 900, { level: 0.45, decay: 0.09, seed: 17 });
    return room(out, 0.3, 0.1, 0.4);
  },
  // A crack, a pitch that falls apart and three splinters
  itemBreak() {
    const out = silence(0.8);
    chipHit(out, 0, 0.03, 14000, 5000, { level: 0.95, decay: 0.035, seed: 19 });
    chipNote(out, 0.002, 0.075, 2600, 260, { duty: 0.5, level: 0.55, decay: 0.12 });
    [2349, 1760, 1175].forEach((pitch, i) =>
      chipNote(out, 0.085 + i * 0.045, 0.05, pitch, pitch * 0.8, {
        duty: 0.125,
        level: 0.26,
        decay: 0.08,
      }),
    );
    return chipSpace(out);
  },
};

// ── Calma: a kalimba, a wooden box and glass, in a quiet room ─────────────────────────────────

/** A struck bar: its note and the overtones that die first */
function bar(
  out,
  at,
  pitch,
  {
    level = 0.5,
    decay = 0.7,
    overtones = [
      [2.76, 0.22, 0.3],
      [5.4, 0.08, 0.15],
    ],
  } = {},
) {
  for (const [ratio, amount, life] of [[1, 1, 1], ...overtones]) {
    const phase = phaser();
    add(
      out,
      at,
      Math.min(decay * life * 1.1, 0.9),
      (t, k) =>
        level * amount * Math.sin(TAU * phase(pitch * ratio)) * pluck(t, k, 0.003, decay * life),
    );
  }
}

/** A knock on something hollow: noise that rings at a few pitches */
function knock(out, at, pitches, { level = 0.5, decay = 0.05, seed = 1, sharpness = 9 } = {}) {
  for (const pitch of pitches) {
    const random = randomOf(seed + Math.round(pitch));
    const ring = filter(sharpness);
    add(
      out,
      at,
      decay * 3,
      (t, k) =>
        level * ring(random() * Math.exp(-t / 0.004), pitch).band * Math.min(1, (1 - k) * 8),
    );
  }
}

const calmSpace = (out) => room(out, 0.75, 0.3, 0.22);

const calma = {
  // A tap on the box, and a fourth that opens: D5 and G5, one over the other
  equip() {
    const out = silence(1);
    knock(out, 0, [410, 780], { level: 0.9, seed: 23 });
    bar(out, 0.004, 587.3, { level: 0.42 });
    bar(out, 0.11, 784, { level: 0.5, decay: 0.8 });
    return calmSpace(out);
  },
  // It closes: G5 back to D5, and a lower tap to leave it there
  unequip() {
    const out = silence(1);
    bar(out, 0, 784, { level: 0.42, decay: 0.45 });
    bar(out, 0.11, 587.3, { level: 0.5, decay: 0.6 });
    knock(out, 0.112, [230, 450], { level: 1, seed: 29 });
    return calmSpace(out);
  },
  // A glass touched with a spoon, with a slow beat between its two notes
  itemUse() {
    const out = silence(1.05);
    const glass = [
      [2.32, 0.4, 0.6],
      [4.25, 0.2, 0.35],
      [6.63, 0.08, 0.2],
    ];
    bar(out, 0, 1174.7, { level: 0.36, decay: 1, overtones: glass });
    bar(out, 0.003, 1181.5, { level: 0.28, decay: 0.95, overtones: [] });
    bar(out, 0.13, 1760, { level: 0.24, decay: 0.8, overtones: glass });
    return calmSpace(out);
  },
  // A ripe apple: the skin gives, then many small soft cracks and the mouth closing
  berryBite() {
    const out = silence(0.66);
    const random = randomOf(31);
    const bites = [
      [0, 0.085, 1, 26],
      [0.15, 0.085, 0.6, 18],
    ];
    for (const [at, seconds, level, cracks] of bites) {
      for (let i = 0; i < cracks; i++) {
        const when = i ? ((random() + 1) / 2) ** 1.5 * seconds : 0;
        const pitch = 900 + (random() + 1) * 1100;
        knock(out, at + when, [pitch], {
          level: level * (i ? 0.35 + 0.35 * Math.abs(random()) : 1.1),
          decay: 0.012,
          seed: 37 + i,
          sharpness: 2,
        });
      }
      const mouth = phaser();
      add(
        out,
        at + 0.004,
        0.12,
        (t, k) =>
          0.4 * level * Math.sin(TAU * mouth(slide(210, 105, k))) * pluck(t, k, 0.006, 0.16),
      );
    }
    return room(out, 0.35, 0.16, 0.2);
  },
  // A dry twig: it bends, snaps, and crumbs fall
  itemBreak() {
    const out = silence(0.85);
    knock(out, 0, [1250, 2100], { level: 1.5, decay: 0.03, seed: 41, sharpness: 4 });
    knock(out, 0.028, [620, 980, 1700], { level: 1.7, decay: 0.06, seed: 43, sharpness: 6 });
    [0.1, 0.145, 0.175, 0.235, 0.31].forEach((at, i) =>
      knock(out, at, [1900 - i * 210], {
        level: 0.6 - i * 0.09,
        decay: 0.03,
        seed: 47 + i,
        sharpness: 7,
      }),
    );
    return calmSpace(out);
  },
};

// ── Neón: detuned saws through a filter, gates and broken samples ─────────────────────────────

/** Three saws not quite in tune and a square under them, through a filter that moves */
function synth(
  out,
  at,
  seconds,
  pitch,
  cutoff,
  { level = 0.5, decay = 0.4, sub = 0.4, resonance = 2.2 } = {},
) {
  const voices = [0.991, 1, 1.009].map((detune) => ({ detune, phase: phaser() }));
  const under = phaser();
  const pass = filter(resonance);
  add(out, at, seconds, (t, k) => {
    const frequency = slide(pitch[0], pitch[1], Math.min(1, k * 2.5));
    const saws = voices.reduce((sum, { detune, phase }) => sum + saw(phase(frequency * detune)), 0);
    const mix = saws / 3 + sub * pulse(under(frequency / 2), 0.5);
    return level * pass(mix, slide(cutoff[0], cutoff[1], k)).low * pluck(t, k, 0.001, decay);
  });
}

/** Noise read at a low rate and in few steps */
function crush(out, at, seconds, rate, { level = 0.5, decay = 0.05, steps = 4, seed = 1 } = {}) {
  const random = randomOf(seed);
  let left = 0;
  let value = 0;
  add(out, at, seconds, (t, k) => {
    left -= slide(rate[0], rate[1], k) / RATE;
    if (left <= 0) {
      left += 1;
      value = Math.round(random() * steps) / steps;
    }
    return level * value * pluck(t, k, 0.0005, decay);
  });
}

const neonSpace = (out) => echo(room(out, 0.28, 0.12, 0.8), 0.125, 0.26, 0.8);

const neon = {
  // The filter opens as the pitch jumps an octave, and it locks
  equip() {
    const out = silence(0.8);
    synth(out, 0, 0.12, [220, 440], [500, 5200], { level: 0.62, decay: 0.4 });
    synth(out, 0.1, 0.2, [659, 659], [7000, 1800], { level: 0.55, decay: 0.24 });
    crush(out, 0.1, 0.025, [16000, 9000], { level: 0.35, decay: 0.03, seed: 53 });
    return neonSpace(out);
  },
  // It unlocks, and the pitch and the filter go down together
  unequip() {
    const out = silence(0.8);
    crush(out, 0, 0.02, [16000, 9000], { level: 0.3, decay: 0.03, seed: 59 });
    synth(out, 0.002, 0.09, [659, 659], [6000, 3000], { level: 0.5, decay: 0.2 });
    synth(out, 0.09, 0.2, [440, 165], [4200, 260], { level: 0.7, decay: 0.34 });
    return neonSpace(out);
  },
  // Three gated flashes of an open chord, the last one left ringing
  itemUse() {
    const out = silence(0.85);
    [0, 0.06, 0.12].forEach((at, i) => {
      const last = i === 2;
      for (const pitch of [740, 1109, 1480]) {
        synth(
          out,
          at,
          last ? 0.4 : 0.035,
          [pitch, pitch],
          [last ? 9000 : 5000, last ? 1500 : 7000],
          {
            level: 0.26,
            decay: last ? 0.42 : 0.2,
            sub: 0,
            resonance: 1.4,
          },
        );
      }
    });
    return neonSpace(out);
  },
  // Chopped by a machine: gated grains of broken noise over a growl
  berryBite() {
    const out = silence(0.55);
    [
      [0, 1],
      [0.022, 0.85],
      [0.044, 0.65],
      [0.125, 0.6],
      [0.147, 0.45],
    ].forEach(([at, level], i) =>
      crush(out, at, 0.016, [15000 - i * 1500, 5000], {
        level: 0.85 * level,
        decay: 0.05,
        steps: 2,
        seed: 61 + i,
      }),
    );
    synth(out, 0.002, 0.085, [190, 80], [2600, 300], { level: 0.75, decay: 0.16, resonance: 3 });
    synth(out, 0.127, 0.07, [150, 75], [1800, 250], { level: 0.45, decay: 0.12, resonance: 3 });
    return room(out, 0.2, 0.08, 0.7);
  },
  // A flash that drops at once, stuttering as it goes out
  itemBreak() {
    const out = silence(0.7);
    crush(out, 0, 0.03, [22000, 12000], { level: 1, decay: 0.035, steps: 2, seed: 71 });
    const carrier = phaser();
    const ring = phaser();
    add(
      out,
      0.001,
      0.1,
      (t, k) =>
        0.75 *
        saw(carrier(slide(3200, 120, k))) *
        Math.sin(TAU * ring(1370)) *
        pluck(t, k, 0.0005, 0.16),
    );
    [0.115, 0.15, 0.185].forEach((at, i) =>
      crush(out, at, 0.014, [9000 - i * 2600, 7000 - i * 2400], {
        level: 0.42 - i * 0.1,
        decay: 0.05,
        steps: 3,
        seed: 73 + i,
      }),
    );
    return neonSpace(out);
  },
};

// ── Levels ───────────────────────────────────────────────────────────────────────────────────

/** The loudest 50 ms of each effect, in dB: that of the effects of the packs it goes with */
const LEVELS = { equip: -15, unequip: -15, itemUse: -15.8, berryBite: -14, itemBreak: -14.2 };
/** No sample over this one, in dB, so the MP3 has room not to clip */
const CEILING = -3;

const linear = (decibels) => 10 ** (decibels / 20);

/** How bright each pack is, in Hz, after its own effects: what is over it fades */
const TONES = {
  aventura: { equip: 2300, unequip: 2100, itemUse: 2900, berryBite: 2300, itemBreak: 3300 },
  calma: { equip: 5000, unequip: 4000, itemUse: 5500, berryBite: 1700, itemBreak: 2700 },
  neon: { equip: 5200, unequip: 5200, itemUse: 5200, berryBite: 3000, itemBreak: 5000 },
};

/** The part of a sound its pack has room for: nothing under 40 Hz, which only takes level */
function voiced(input, tone) {
  const rumble = filter(0.7);
  const bright = filter(0.7);
  return input.map((sample) => bright(rumble(sample, 40).high, tone).low);
}

function loudest(samples) {
  const span = Math.round(0.05 * RATE);
  let sum = 0;
  let most = 0;
  samples.forEach((sample, i) => {
    sum += sample ** 2 - (i >= span ? samples[i - span] ** 2 : 0);
    most = Math.max(most, sum);
  });
  return Math.sqrt(most / span);
}

/** To its level; the peaks over the ceiling are rounded, never cut */
function levelled(input, level) {
  const top = linear(CEILING);
  let gain = linear(level) / loudest(input);
  let out = input;
  for (let turn = 0; turn < 6; turn++) {
    out = input.map((sample) => {
      const wanted = sample * gain;
      const size = Math.abs(wanted);
      const knee = top * 0.6;
      return size <= knee
        ? wanted
        : Math.sign(wanted) * (knee + (top - knee) * Math.tanh((size - knee) / (top - knee)));
    });
    gain *= linear(level) / loudest(out);
  }
  const fade = Math.round(0.06 * RATE);
  return out.map((sample, i) => sample * Math.min(1, (out.length - i) / fade));
}

function write(file, samples) {
  const { status, stderr } = spawnSync(
    'ffmpeg',
    ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', '-'].concat([
      '-c:a',
      'libmp3lame',
      '-b:a',
      '64k',
      '-map_metadata',
      '-1',
      file,
    ]),
    { input: Buffer.from(Float32Array.from(samples).buffer) },
  );
  if (status !== 0) {
    throw new Error(`ffmpeg could not write ${file}: ${stderr ?? 'is it installed?'}`);
  }
}

const folder = process.argv[2] ?? PACKS;
for (const [pack, effects] of Object.entries({ aventura, calma, neon })) {
  mkdirSync(join(folder, pack, 'fx'), { recursive: true });
  for (const [name, make] of Object.entries(effects)) {
    write(
      join(folder, pack, 'fx', `${name}.mp3`),
      levelled(voiced(make(), TONES[pack][name]), LEVELS[name]),
    );
  }
}
