import { vi } from 'vitest';
import { AUDIO_CONTEXT, SOUND_LOADER } from '../sound/sound.service';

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

/** A decoded file, which lasts two seconds and knows where it came from */
type FakeBuffer = { url: string; duration: number };

class FakeSource extends FakeNode {
  buffer: FakeBuffer | null = null;
  loop = false;
  loopStart = 0;
  loopEnd = 0;
  readonly playbackRate = new FakeParam();
  readonly start = vi.fn();
  readonly stop = vi.fn();
}

export class FakeAudioContext {
  currentTime = 10;
  state = 'running';
  readonly destination = new FakeNode();
  readonly gains: FakeGain[] = [];
  readonly sources: FakeSource[] = [];
  readonly resume = vi.fn(() => Promise.resolve());
  readonly suspend = vi.fn(() => Promise.resolve());
  readonly close = vi.fn(() => Promise.resolve());
  createGain() {
    const gain = new FakeGain();
    this.gains.push(gain);
    return gain;
  }
  createBufferSource() {
    const source = new FakeSource();
    this.sources.push(source);
    return source;
  }
  decodeAudioData(data: ArrayBuffer) {
    return Promise.resolve({ url: new TextDecoder().decode(data), duration: 2 });
  }
  /** Master, effects and music, in the order the service makes them */
  buses() {
    const [master, effects, music] = this.gains;
    return { master, effects, music };
  }
  /** The tunes that have been started */
  loops() {
    return this.sources.filter((source) => source.loop);
  }
  /** The volume of each tune that has been started, over its recordings */
  outputs() {
    const { music } = this.buses();
    return this.gains.filter((gain) => gain.outputs[0] === music);
  }
}

/** A fake Web Audio, with every file there but the [missing] ones */
export function soundProviders({ audio = true, missing = [] as string[] } = {}) {
  const context = new FakeAudioContext();
  const create = vi.fn(() => (audio ? (context as unknown as AudioContext) : null));
  const urls: string[] = [];
  const download = (url: string) => {
    urls.push(url);
    return missing.some((file) => url.endsWith(file))
      ? Promise.reject(new Error('404'))
      : Promise.resolve(new TextEncoder().encode(url).buffer as ArrayBuffer);
  };
  return {
    context,
    create,
    urls,
    providers: [
      { provide: AUDIO_CONTEXT, useValue: create },
      { provide: SOUND_LOADER, useValue: download },
    ],
  };
}
