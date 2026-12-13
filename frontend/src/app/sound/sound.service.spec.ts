import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TRACKS } from './music/library';
import { Music } from './music/track';
import { SOUND_EFFECTS } from './sound-effects';
import {
  AUDIO_CONTEXT,
  MUSIC_LIBRARY,
  MusicLibrary,
  SOUND_SETTINGS_KEY,
  SoundService,
} from './sound.service';

class FakeParam {
  value = 1;
  readonly calls: (string | number)[][] = [];
  cancelScheduledValues(...args: number[]) {
    this.calls.push(['cancel', ...args]);
  }
  setValueAtTime(...args: number[]) {
    this.calls.push(['set', ...args]);
  }
  linearRampToValueAtTime(...args: number[]) {
    this.calls.push(['linear', ...args]);
  }
  exponentialRampToValueAtTime(...args: number[]) {
    this.calls.push(['exponential', ...args]);
  }
  setTargetAtTime(...args: number[]) {
    this.calls.push(['target', ...args]);
  }
  /** Value of the last target it was sent to */
  target(): number | undefined {
    return this.calls.filter(([kind]) => kind === 'target').at(-1)?.[1] as number | undefined;
  }
}

class FakeNode {
  readonly outputs: unknown[] = [];
  readonly disconnect = vi.fn();
  connect<T>(node: T): T {
    this.outputs.push(node);
    return node;
  }
}

class FakeGain extends FakeNode {
  readonly gain = new FakeParam();
}

class FakeSource extends FakeNode {
  type = '';
  buffer: unknown = null;
  readonly frequency = new FakeParam();
  readonly start = vi.fn();
  readonly stop = vi.fn();
}

class FakeContext {
  currentTime = 10;
  state = 'running';
  readonly sampleRate = 8;
  readonly destination = new FakeNode();
  readonly gains: FakeGain[] = [];
  readonly sources: FakeSource[] = [];
  readonly buffers: Float32Array[] = [];
  readonly resume = vi.fn(() => Promise.resolve());
  readonly suspend = vi.fn(() => Promise.resolve());
  readonly close = vi.fn(() => Promise.resolve());
  createGain() {
    const gain = new FakeGain();
    this.gains.push(gain);
    return gain;
  }
  createOscillator() {
    const source = new FakeSource();
    this.sources.push(source);
    return source;
  }
  createBufferSource() {
    const source = new FakeSource();
    source.type = 'noise';
    this.sources.push(source);
    return source;
  }
  createBuffer(_channels: number, length: number) {
    const samples = new Float32Array(length);
    this.buffers.push(samples);
    return { getChannelData: () => samples };
  }
  /** Master, effects and music, in the order the service makes them */
  buses() {
    const [master, effects, music] = this.gains;
    return { master, effects, music };
  }
}

/** How many notes one pass of a tune has */
const notes = (music: Music) => TRACKS[music].layers().flatMap(({ tones }) => tones).length;

describe('SoundService', () => {
  afterEach(() => {
    localStorage.clear();
    vi.useRealTimers();
  });

  function setup({
    platform = 'browser',
    audio = true,
    library = (): MusicLibrary | Promise<MusicLibrary> => ({ TRACKS }),
  } = {}) {
    const context = new FakeContext();
    const create = vi.fn(() => (audio ? (context as unknown as AudioContext) : null));
    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: platform },
        { provide: AUDIO_CONTEXT, useValue: create },
        { provide: MUSIC_LIBRARY, useValue: library },
      ],
    });
    const sound = TestBed.inject(SoundService);
    return { sound, context, create };
  }

  const tap = () => document.dispatchEvent(new Event('pointerdown'));

  /** Clicks a new element in the page, and how many sounds that started */
  function click(html: string, context: FakeContext): number {
    const host = document.createElement('div');
    host.innerHTML = html;
    document.body.appendChild(host);
    const before = context.sources.length;
    (host.querySelector('[data-target]') as HTMLElement).click();
    host.remove();
    return context.sources.length - before;
  }

  it('holds an effect back as long as it is asked to', () => {
    const { sound, context } = setup();
    tap();
    const before = context.sources.length;

    sound.play('place', 0, 0.5);

    expect(context.sources).toHaveLength(before + SOUND_EFFECTS.place.length);
    const gain = context.gains.at(-1)!.gain;
    expect(gain.calls[0][2]).toBeCloseTo(context.currentTime + 0.51);
  });

  it('stays silent until the first tap, then plays the tune it was asked for', () => {
    const { sound, context, create } = setup();
    sound.play('select');
    sound.playMusic('menu');
    expect(create).not.toHaveBeenCalled();

    tap();
    expect(create).toHaveBeenCalledTimes(1);
    expect(context.resume).toHaveBeenCalled();
    const { master, effects, music } = context.buses();
    expect(master.outputs).toEqual([context.destination]);
    expect([master.gain.target(), effects.gain.target(), music.gain.target()]).toEqual([
      0.6, 1, 0.45,
    ]);
    expect(context.sources).toHaveLength(notes('menu'));

    // Later taps do not make another context
    tap();
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('plays each tone of an effect with its own envelope', () => {
    const { sound, context } = setup();
    tap();
    sound.play('throw');
    const [noise, whoosh] = context.sources;
    expect(context.sources).toHaveLength(SOUND_EFFECTS.throw.length);
    expect(noise.type).toBe('noise');
    expect(context.buffers).toHaveLength(1);
    expect(whoosh.type).toBe('triangle');
    expect({
      frequency: whoosh.frequency.calls,
      envelope: context.gains.at(-1)!.gain.calls,
      start: whoosh.start.mock.calls,
      stop: whoosh.stop.mock.calls,
    }).toMatchSnapshot();

    // The noise is made only once
    sound.play('hit');
    expect(context.buffers).toHaveLength(1);

    // An effect can be played higher
    sound.play('goodThrow', 12);
    const chime = context.sources.at(-SOUND_EFFECTS.goodThrow.length)!;
    expect(chime.frequency.calls[0]).toContain(SOUND_EFFECTS.goodThrow[0].frequency * 2);
  });

  it('sounds the buttons and links of the page, unless they ask for silence', () => {
    const { context } = setup();
    tap();
    expect(click('<button data-target>Go</button>', context)).toBe(SOUND_EFFECTS.select.length);
    expect(click('<a href="#" data-target data-sound="back">Back</a>', context)).toBe(
      SOUND_EFFECTS.back.length,
    );
    expect(click('<a href="#" data-target data-sound="nope">?</a>', context)).toBe(
      SOUND_EFFECTS.select.length,
    );
    expect(click('<div data-silent><button data-target>Ball</button></div>', context)).toBe(0);
    expect(click('<p data-target>Text</p>', context)).toBe(0);
  });

  it('mutes, turns off each part and remembers the choice', () => {
    vi.useFakeTimers();
    const { sound, context } = setup();
    tap();
    sound.playMusic('throw');
    const playing = context.gains.find((gain) => gain.outputs[0] === context.buses().music)!;

    sound.update({ effects: false });
    const before = context.sources.length;
    sound.play('select');
    expect(context.sources).toHaveLength(before);
    expect(context.buses().effects.gain.target()).toBe(0);

    sound.update({ muted: true, volume: 0.3 });
    expect(context.buses().master.gain.target()).toBe(0);
    expect(playing.gain.target()).toBe(0);
    vi.advanceTimersByTime(400);
    expect(playing.disconnect).toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem(SOUND_SETTINGS_KEY)!)).toEqual({
      muted: true,
      effects: false,
      music: true,
      volume: 0.3,
    });

    sound.update({ muted: false, music: false });
    expect(context.buses().master.gain.target()).toBe(0.3);
    expect(context.buses().music.gain.target()).toBe(0);
  });

  it('changes tune between screens and keeps one looping', () => {
    vi.useFakeTimers();
    const { sound, context } = setup();
    tap();
    sound.playMusic('pokedex');
    const pass = TRACKS.pokedex;
    expect(context.sources).toHaveLength(notes('pokedex'));

    // Asking again for the same tune does not start it over
    sound.playMusic('pokedex');
    expect(context.sources).toHaveLength(notes('pokedex'));

    // The next pass is scheduled a second before this one ends
    context.currentTime += pass.length;
    vi.advanceTimersByTime(pass.length * 1000);
    expect(context.sources).toHaveLength(notes('pokedex') * 2);

    sound.playMusic(null);
    vi.advanceTimersByTime(pass.length * 3000);
    expect(context.sources).toHaveLength(notes('pokedex') * 2);
  });

  it('lets one tune end before the next one comes in', () => {
    vi.useFakeTimers();
    const { sound, context } = setup();
    tap();
    sound.playMusic('pokedex');
    const first = context.gains.find((gain) => gain.outputs[0] === context.buses().music)!;

    sound.playMusic('shop');

    const second = context.gains
      .filter((gain) => gain.outputs[0] === context.buses().music)
      .at(-1)!;
    expect(first.gain.calls).toEqual([
      ['cancel', 10],
      ['target', 0, 10, 0.1],
    ]);
    expect(second.gain.calls).toEqual([
      ['set', 0, 10],
      ['set', 0, 10.5],
      ['linear', 1, 10.9],
    ]);
    expect(context.sources.at(-1)!.start.mock.calls[0][0]).toBeGreaterThanOrEqual(10.5);
    vi.advanceTimersByTime(400);
    expect(first.disconnect).toHaveBeenCalled();
  });

  it('plays the tune of a minigame over the one of the page until it lets go', () => {
    vi.useFakeTimers();
    const { sound, context } = setup();
    tap();
    sound.playMusic('arcade');
    let count = context.sources.length;
    const added = () => {
      const notes = context.sources.length - count;
      count = context.sources.length;
      return notes;
    };

    const release = sound.holdMusic('lights');
    expect(added()).toBe(notes('lights'));

    // The page changes underneath without being heard
    sound.playMusic('menu');
    expect(added()).toBe(0);

    release();
    expect(added()).toBe(notes('menu'));
  });

  it('brings in more voices as the game heats up, without starting the tune over', () => {
    const { sound, context } = setup();
    tap();
    sound.playMusic('throw');
    const output = context.gains.find((gain) => gain.outputs[0] === context.buses().music)!;
    // The envelopes of the notes go to the output too, but their volume is never read
    const layers = context.gains.filter(
      (gain) => gain.outputs[0] === output && !gain.gain.calls.length,
    );
    const count = context.sources.length;
    expect(layers.map((layer) => layer.gain.value)).toEqual([0, 0]);
    expect(count).toBe(notes('throw'));

    const targets = () => layers.map((layer) => layer.gain.calls.at(-1)?.[1]);
    sound.setIntensity(1);
    expect(targets()).toEqual([1, 0]);
    sound.setIntensity(2);
    expect(targets()).toEqual([1, 1]);
    sound.setIntensity(0);
    expect(targets()).toEqual([0, 0]);
    expect(context.sources).toHaveLength(count);
  });

  it('asks for the tunes once, when there is one to play, and again if that fails', async () => {
    const library = vi
      .fn<() => Promise<MusicLibrary>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue({ TRACKS });
    const { sound, context } = setup({ library });
    tap();
    expect(library).not.toHaveBeenCalled();

    sound.playMusic('menu');
    await Promise.resolve();
    await Promise.resolve();
    expect(context.sources).toHaveLength(0);

    sound.playMusic('idle');
    sound.playMusic('menu');
    await Promise.resolve();
    await Promise.resolve();

    expect(library).toHaveBeenCalledTimes(2);
    expect(context.sources).toHaveLength(notes('menu'));
  });

  it('lowers the music while the capture fanfare plays', () => {
    const { sound, context } = setup();
    tap();
    sound.play('caught');
    const targets = context.buses().music.gain.calls.filter(([kind]) => kind === 'target');
    expect(targets.slice(-2).map(([, value]) => value)).toEqual([0.45 * 0.15, 0.45]);

    // And silences it for a moment of suspense
    sound.hush(2);
    const hushed = context.buses().music.gain.calls.filter(([kind]) => kind === 'target');
    expect(hushed.slice(-2).map(([, value, at]) => [value, at])).toEqual([
      [0, context.currentTime],
      [0.45, context.currentTime + 2],
    ]);

    sound.update({ music: false });
    const count = context.buses().music.gain.calls.length;
    sound.play('caught');
    expect(context.buses().music.gain.calls).toHaveLength(count);
  });

  it('pauses with the page and wakes up on the next tap', () => {
    const { context } = setup();
    tap();
    const visibility = vi.spyOn(document, 'visibilityState', 'get');
    visibility.mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(context.suspend).toHaveBeenCalled();

    visibility.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(context.resume).toHaveBeenCalledTimes(2);

    context.state = 'suspended';
    document.dispatchEvent(new KeyboardEvent('keydown'));
    expect(context.resume).toHaveBeenCalledTimes(3);
    visibility.mockRestore();
  });

  it('closes the context when the app goes away', () => {
    const { context } = setup();
    tap();
    TestBed.resetTestingModule();
    expect(context.close).toHaveBeenCalled();
    // Its listeners are gone too
    expect(click('<button data-target>Go</button>', context)).toBe(0);
  });

  it('does nothing in a browser without Web Audio', () => {
    const { sound } = setup({ audio: false });
    tap();
    expect(() => sound.play('select')).not.toThrow();
  });

  it('reads the stored choice and ignores what makes no sense', () => {
    localStorage.setItem(SOUND_SETTINGS_KEY, '{"muted":true,"effects":"no","volume":4}');
    expect(setup().sound.settings()).toEqual({
      muted: true,
      effects: true,
      music: true,
      volume: 0.6,
    });
  });

  it('falls back to the defaults when the stored choice is broken', () => {
    localStorage.setItem(SOUND_SETTINGS_KEY, '{broken');
    expect(setup().sound.settings().volume).toBe(0.6);
  });

  it('never sounds on the server', () => {
    localStorage.setItem(SOUND_SETTINGS_KEY, '{"muted":true}');
    const { sound, create } = setup({ platform: 'server' });
    expect(sound.settings().muted).toBe(false);
    sound.update({ volume: 0.1 });
    tap();
    expect(create).not.toHaveBeenCalled();
    expect(localStorage.getItem(SOUND_SETTINGS_KEY)).toBe('{"muted":true}');
  });
});
