import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  computed,
  DestroyRef,
  effect as onChange,
  inject,
  Injectable,
  InjectionToken,
  PLATFORM_ID,
  signal,
  untracked,
} from '@angular/core';
import { asSoundStyleId, DEFAULT_SOUND_STYLE_ID, SoundStyleId } from '../models/trainer.model';
import { GuestProgressService } from '../services/guest-progress.service';
import { SessionStorageService } from '../services/session-storage.service';
import { FIELD_LOOP, FieldLoop, FieldSound } from './field-sounds';
import loops from './loops.json';
import type { MoveSound } from './move-sounds';
import type { Intensity, Music } from './music';
import { SOUND_EFFECTS, SoundEffect } from './sound-effects';

export const SOUND_SETTINGS_KEY = 'pokegame.sound';

export interface SoundSettings {
  /** Silences everything at once, from the button in the bottom bar */
  muted: boolean;
  effects: boolean;
  music: boolean;
  /** From 0 to 1 */
  volume: number;
}

export const DEFAULT_SOUND_SETTINGS: SoundSettings = {
  muted: false,
  effects: true,
  music: true,
  volume: 0.6,
};

/** Makes the audio context, which browsers only let sound after a tap or a key */
export const AUDIO_CONTEXT = new InjectionToken<() => AudioContext | null>('AUDIO_CONTEXT', {
  providedIn: 'root',
  factory: () => () => (typeof AudioContext === 'undefined' ? null : new AudioContext()),
});

/** Downloads a sound file */
export const SOUND_LOADER = new InjectionToken<(url: string) => Promise<ArrayBuffer>>(
  'SOUND_LOADER',
  {
    providedIn: 'root',
    factory: () => async (url) => {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`${response.status} ${url}`);
      }
      return response.arrayBuffer();
    },
  },
);

/** What the shop can play of a pack: three of its tunes, or a few of its effects in a row */
export type SoundSample = 'menu' | 'trainer' | 'throw' | 'sounds';
export type Listening = { style: SoundStyleId; sample: SoundSample };

/** The effects heard one after another as the sample of a pack */
export const SAMPLE_EFFECTS: readonly SoundEffect[] = ['select', 'purchase', 'hit', 'caught'];
/** Seconds between two of them */
const SAMPLE_GAP = 0.25;

/** How long each tune of each pack is, which is where it starts over */
const LOOPS: Record<SoundStyleId, Record<string, number>> = loops;
/** The music is softer than the effects, so they are always heard over it */
const MUSIC_LEVEL = 0.13;
const EFFECTS_LEVEL = 0.385;
/** How much of the music is left while a fanfare plays */
const DUCKED = 0.15;
/** Effects with a tune of their own, which the music makes room for */
const FANFARES: readonly SoundEffect[] = [
  'trade',
  'caught',
  'jPoco',
  'jRaro',
  'jLeg',
  'mineralFound',
  'digOver',
  'reward',
  'levelup',
  'evomusic',
];
/** Seconds a tune takes to leave, before the next one comes in over as long */
const FADE = 0.4;
/** An effect still downloading is dropped when it would be heard this many seconds late */
const LATE = 1;
/** How much of the tail of the sound of a move is left when the battle goes faster: it fades */
const TAIL_FROM = 0.7;
/** Seconds the sound of a move that is cut short takes to leave */
const CUT = 0.08;
/** How closely the volume of a weather follows how strongly it is drawn, in seconds */
const FOLLOW = 0.08;
/** Decoded tunes kept, the last ones played: each one takes several megabytes */
const TUNES_KEPT = 3;

interface Playing {
  output: GainNode;
  /** One recording of the tune, or one for each intensity it has, all in time */
  layers: { name: string; source: AudioBufferSourceNode; gain: GainNode }[];
  key: string;
  /** Where in the tune it started, and when */
  from: number;
  at: number;
  /** Seconds until it starts over */
  loop: number;
}

/** The sound of a weather or a terrain, from when it is asked for until it is stopped */
interface Background {
  sound: FieldSound;
  level: number;
  /** The page waits under something else */
  held: boolean;
  /** Where in the loop it was left */
  from: number;
  playing: { url: string; source: AudioBufferSourceNode; volume: GainNode; at: number } | null;
}

/** A file on its way, or already decoded */
interface Sound {
  buffer?: AudioBuffer;
  loading: Promise<AudioBuffer | null>;
}

const effectUrl = (style: SoundStyleId, effect: SoundEffect | MoveSound | FieldSound) =>
  `assets/sound/${style}/fx/${effect}.mp3`;
const tuneUrl = (style: SoundStyleId, tune: string) => `assets/sound/${style}/${tune}.mp3`;

/**
 * Sound effects and music, recorded in packs and played with the Web Audio API. Only the files of
 * the pack of the trainer are downloaded, each tune once it is about to sound. Nothing sounds
 * until the player taps or presses a key, as browsers require, nothing at all on the server, and
 * a file that does not arrive is just silence. Buttons and links make a sound on their own:
 * `data-sound` picks another effect and `data-silent` leaves an element quiet.
 */
@Injectable({ providedIn: 'root' })
export class SoundService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly document = inject(DOCUMENT);
  private readonly createContext = inject(AUDIO_CONTEXT);
  private readonly download = inject(SOUND_LOADER);
  private readonly session = inject(SessionStorageService);
  private readonly guest = inject(GuestProgressService);

  private readonly state = signal<SoundSettings>(this.read());
  readonly settings = this.state.asReadonly();

  /** The pack the trainer hears: kept with their account or, without one, in this browser */
  readonly style = computed(
    (): SoundStyleId =>
      asSoundStyleId(
        this.session.token() ? this.session.user()?.soundStyle : this.guest.trainer().soundStyle,
      ) ?? DEFAULT_SOUND_STYLE_ID,
  );

  private readonly preview = signal<Listening | null>(null);
  /** What is being listened to in the shop instead of the music of the page */
  readonly listening = this.preview.asReadonly();

  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private effectsBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private previewMusicBus: GainNode | null = null;
  private previewEffectsBus: GainNode | null = null;
  private readonly sounds = new Map<string, Sound>();
  /** Those of the moves of the battle, fetched ahead too */
  private readonly moveSounds = new Set<MoveSound>();
  /** The sounds of moves being heard, which stop halfway when the page waits */
  private readonly moving = new Set<{ pause(): void; resume(): void }>();
  /** The weather and the terrain being heard, or that would be if the sound was on */
  private readonly backgrounds = new Set<Background>();
  private tunes: string[] = [];
  /** The tune of the current page, which waits for the first tap */
  private page: Music | null = null;
  /** Tunes asked for over the one of the page, the last one on top */
  private held: { music: Music }[] = [];
  /** Those of the page that waits under something else, back with it */
  private aside: { music: Music }[] = [];
  /** The tune left halfway, to go on from there */
  private halfway: { key: string; at: number } | null = null;
  private intensity: Intensity = 0;
  /** The tune that should be heard, maybe still downloading */
  private wanted: string | null = null;
  private playing: Playing | null = null;
  /** When the tune that is leaving will be gone */
  private quietAt = 0;
  private sampling: AudioBufferSourceNode[] = [];
  private sampleEnd: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    if (!this.isBrowser) {
      return;
    }
    // Another pack is heard as soon as it is chosen
    onChange(() => {
      this.style();
      untracked(() => this.restyle());
    });
    const listeners = new AbortController();
    const options = { capture: true, signal: listeners.signal };
    this.document.addEventListener('pointerdown', () => this.unlock(), options);
    this.document.addEventListener('keydown', () => this.unlock(), options);
    this.document.addEventListener('click', (event) => this.onClick(event), options);
    // Phones keep pages running in the background: the music stops with them
    this.document.addEventListener(
      'visibilitychange',
      () => {
        if (this.document.visibilityState === 'hidden') {
          void this.context?.suspend();
        } else {
          void this.context?.resume();
        }
      },
      options,
    );
    inject(DestroyRef).onDestroy(() => {
      listeners.abort();
      this.stopSample();
      this.stopMusic();
      this.backgrounds.forEach((background) => this.silence(background));
      this.backgrounds.clear();
      void this.context?.close();
    });
  }

  update(changes: Partial<SoundSettings>): void {
    this.state.update((settings) => ({ ...settings, ...changes }));
    if (this.isBrowser) {
      localStorage.setItem(SOUND_SETTINGS_KEY, JSON.stringify(this.state()));
    }
    this.applyLevels();
    this.preload();
    this.syncMusic();
    this.syncBackgrounds();
  }

  /**
   * `semitones` raises the effect, for a sound that climbs with each success, and `delay` holds
   * it back that many seconds, to play after another one
   */
  play(effect: SoundEffect, semitones = 0, delay = 0): void {
    const { muted, effects } = this.state();
    if (!this.context || !this.effectsBus || muted || !effects) {
      return;
    }
    this.sample(this.style(), effect, this.effectsBus, semitones, delay, (length) => {
      if (FANFARES.includes(effect)) {
        this.duck(delay + length);
      }
    });
  }

  /** The sounds of the moves about to be used are fetched ahead, once there is where to play them */
  prepareMoves(sounds: Iterable<MoveSound>): void {
    for (const sound of sounds) {
      this.moveSounds.add(sound);
    }
    this.preload();
  }

  /**
   * A sound of a move, with its own pitch at any speed: a faster battle only cuts its tail. The
   * returned function silences it, for a move that ends before it
   */
  playMove(sound: MoveSound, speed = 1): () => void {
    const { muted, effects } = this.state();
    const { context, effectsBus } = this;
    if (!context || !effectsBus || muted || !effects) {
      return () => undefined;
    }
    const volume = context.createGain();
    volume.connect(effectsBus);
    let source: AudioBufferSourceNode | null = null;
    let stopped = false;
    /** Seconds already heard before the page waited, and when it went on */
    let heard = 0;
    let since = 0;
    /** The page waits: what there is to play when it is back, if it has arrived */
    let waiting: { buffer: AudioBuffer | null } | null = null;
    const asked = context.currentTime;
    const start = (buffer: AudioBuffer) => {
      const now = context.currentTime;
      const length = buffer.duration / Math.max(1, speed);
      const node = context.createBufferSource();
      source = node;
      since = now;
      node.buffer = buffer;
      node.connect(volume);
      if (speed > 1) {
        volume.gain.setValueAtTime(1, Math.max(now, now + length * TAIL_FROM - heard));
        volume.gain.linearRampToValueAtTime(0, now + length - heard);
      }
      node.onended = () => {
        if (source === node) {
          this.moving.delete(move);
        }
      };
      node.start(now, heard, length - heard);
    };
    const move = {
      pause: () => {
        waiting = { buffer: source?.buffer ?? null };
        if (source) {
          heard += context.currentTime - since;
          source.stop();
          source = null;
          volume.gain.cancelScheduledValues(context.currentTime);
        }
      },
      resume: () => {
        const buffer = waiting?.buffer;
        waiting = null;
        if (buffer && !stopped && heard < buffer.duration / Math.max(1, speed)) {
          start(buffer);
        } else {
          this.moving.delete(move);
        }
      },
    };
    this.moving.add(move);
    const file = this.fetch(effectUrl(this.style(), sound));
    if (file.buffer) {
      start(file.buffer);
    } else {
      void file.loading.then((buffer) => {
        if (waiting) {
          waiting.buffer = buffer;
        } else if (buffer && !stopped && context.currentTime - asked <= LATE / speed) {
          start(buffer);
        } else {
          this.moving.delete(move);
        }
      });
    }
    return () => {
      if (stopped) {
        return;
      }
      stopped = true;
      this.moving.delete(move);
      const now = context.currentTime;
      volume.gain.cancelScheduledValues(now);
      volume.gain.setTargetAtTime(0, now, CUT / 4);
      source?.stop(now + CUT);
    };
  }

  /**
   * What is heard behind the battle while a weather or a terrain lasts, over and over and silent
   * until it is given a level. It follows the effects in the settings and waits with the page
   */
  playField(sound: FieldSound): FieldLoop {
    const background: Background = {
      sound,
      level: 0,
      held: false,
      from: FIELD_LOOP.from,
      playing: null,
    };
    this.backgrounds.add(background);
    this.syncBackground(background);
    return {
      level: (value) => {
        const level = Math.min(1, Math.max(0, value));
        if (level === background.level) {
          return;
        }
        background.level = level;
        background.playing?.volume.gain.setTargetAtTime(level, this.context!.currentTime, FOLLOW);
      },
      stop: () => {
        if (this.backgrounds.delete(background)) {
          this.silence(background);
          // It is long, and the next battle may have another one
          this.sounds.delete(effectUrl(this.style(), sound));
        }
      },
    };
  }

  /** The music goes quiet for a moment of suspense, and comes back after it */
  hush(seconds: number): void {
    this.duck(seconds, 0);
  }

  /** The tune for the current page, or none */
  playMusic(music: Music | null): void {
    this.page = music;
    this.syncMusic();
  }

  /** A tune over the one of the page, as a minigame has, until the returned function is called */
  holdMusic(music: Music): () => void {
    const hold = { music };
    this.held.push(hold);
    this.syncMusic();
    return () => {
      this.held = this.held.filter((other) => other !== hold);
      this.aside = this.aside.filter((other) => other !== hold);
      this.syncMusic();
    };
  }

  /**
   * The page goes quiet under something else, which starts without music and can hold its own. The
   * returned function brings the tune, the sound of a move and that of a weather back where they
   * were.
   */
  standBy(): () => void {
    const { playing, context, page } = this;
    const halfway =
      playing && context
        ? {
            key: playing.key,
            at: (playing.from + Math.max(0, context.currentTime - playing.at)) % playing.loop,
          }
        : null;
    const moves = [...this.moving];
    moves.forEach((move) => move.pause());
    const backgrounds = [...this.backgrounds];
    const hold = (held: boolean) =>
      backgrounds.forEach((background) => {
        background.held = held;
        this.syncBackground(background);
      });
    hold(true);
    this.aside = this.held;
    this.held = [];
    this.page = null;
    this.syncMusic();
    return () => {
      this.held = this.aside;
      this.aside = [];
      // It may have gone to another page meanwhile
      this.page ??= page;
      this.halfway = halfway;
      this.syncMusic();
      this.halfway = null;
      moves.forEach((move) => move.resume());
      hold(false);
    };
  }

  /** Plays a sample of a pack, whether the trainer has it or not, instead of the page's music */
  listen(style: SoundStyleId, sample: SoundSample): void {
    this.stopSample();
    const listening = { style, sample };
    this.preview.set(listening);
    this.syncMusic();
    if (sample === 'sounds' && this.context) {
      void this.playSamples(listening);
    }
  }

  /** Back to the music of the page */
  stopListening(): void {
    if (!this.preview()) {
      return;
    }
    this.stopSample();
    this.preview.set(null);
    this.syncMusic();
  }

  /** How heated the game is. A tune with a softer recording crosses over to it */
  setIntensity(intensity: Intensity): void {
    this.intensity = intensity;
    const { playing, context } = this;
    if (!playing || !context) {
      return;
    }
    const heard = this.heard(playing.layers.map(({ name }) => name));
    for (const { name, gain } of playing.layers) {
      const now = context.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(name === heard ? 1 : 0, now + FADE);
    }
  }

  private unlock(): void {
    if (this.context) {
      // Safari suspends it again after a while without sound
      if (this.context.state === 'suspended' && this.document.visibilityState !== 'hidden') {
        void this.context.resume();
      }
      return;
    }
    const context = this.createContext();
    if (!context) {
      return;
    }
    this.context = context;
    this.master = context.createGain();
    this.master.connect(context.destination);
    this.effectsBus = context.createGain();
    this.effectsBus.connect(this.master);
    this.musicBus = context.createGain();
    this.musicBus.connect(this.master);
    this.previewMusicBus = context.createGain();
    this.previewMusicBus.gain.value = MUSIC_LEVEL;
    this.previewMusicBus.connect(this.master);
    this.previewEffectsBus = context.createGain();
    this.previewEffectsBus.gain.value = EFFECTS_LEVEL;
    this.previewEffectsBus.connect(this.master);
    void context.resume();
    this.applyLevels();
    this.preload();
    this.syncMusic();
    this.syncBackgrounds();
  }

  private onClick(event: Event): void {
    const target = event.target instanceof Element ? event.target : null;
    const element = target?.closest('button, a[href], summary, [data-sound]');
    if (!element || element.closest('[data-silent]')) {
      return;
    }
    const effect = element.getAttribute('data-sound');
    this.play(SOUND_EFFECTS.find((name) => name === effect) ?? 'select');
  }

  private applyLevels(): void {
    const { muted, effects, music, volume } = this.state();
    this.level(this.master, muted ? 0 : volume);
    this.level(this.effectsBus, effects ? EFFECTS_LEVEL : 0);
    this.level(this.musicBus, music ? MUSIC_LEVEL : 0);
  }

  private level(node: GainNode | null, value: number): void {
    if (node && this.context) {
      node.gain.setTargetAtTime(value, this.context.currentTime, 0.02);
    }
  }

  /** The music steps back while a fanfare plays */
  private duck(seconds: number, level = DUCKED): void {
    const { music } = this.state();
    if (!this.musicBus || !this.context || !music) {
      return;
    }
    const now = this.context.currentTime;
    this.musicBus.gain.setTargetAtTime(MUSIC_LEVEL * level, now, 0.05);
    this.musicBus.gain.setTargetAtTime(MUSIC_LEVEL, now + seconds, 0.3);
  }

  private restyle(): void {
    const kept = [this.style(), this.preview()?.style];
    for (const url of this.sounds.keys()) {
      if (!kept.some((style) => url.startsWith(`assets/sound/${style}/`))) {
        this.sounds.delete(url);
      }
    }
    this.preload();
    this.syncMusic();
    this.syncBackgrounds();
  }

  /** The effects of the pack are fetched ahead, so each one sounds as soon as it is asked for */
  private preload(): void {
    const { muted, effects } = this.state();
    if (this.context && !muted && effects) {
      for (const effect of [...SOUND_EFFECTS, ...this.moveSounds]) {
        this.fetch(effectUrl(this.style(), effect));
      }
    }
  }

  private fetch(url: string): Sound {
    let sound = this.sounds.get(url);
    if (!sound) {
      const entry: Sound = {
        loading: this.download(url)
          .then((data) => this.context!.decodeAudioData(data))
          .then(
            (buffer) => (entry.buffer = buffer),
            () => {
              // Asked for again the next time
              this.sounds.delete(url);
              return null;
            },
          ),
      };
      sound = entry;
      this.sounds.set(url, sound);
    }
    return sound;
  }

  private syncBackgrounds(): void {
    this.backgrounds.forEach((background) => this.syncBackground(background));
  }

  /** Starts it, stops it or changes its pack, whichever goes with the settings */
  private syncBackground(background: Background): void {
    const { muted, effects } = this.state();
    const { context, effectsBus } = this;
    const heard = this.backgrounds.has(background) && !background.held && !muted && effects;
    const url = effectUrl(this.style(), background.sound);
    if (background.playing && (!heard || background.playing.url !== url)) {
      this.silence(background);
    }
    if (!context || !effectsBus || !heard || background.playing) {
      return;
    }
    const { buffer, loading } = this.fetch(url);
    if (!buffer) {
      void loading.then((arrived) => arrived && this.syncBackground(background));
      return;
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = FIELD_LOOP.from;
    source.loopEnd = FIELD_LOOP.to;
    const volume = context.createGain();
    const at = context.currentTime;
    volume.gain.setValueAtTime(0, at);
    volume.gain.setTargetAtTime(background.level, at, FOLLOW);
    source.connect(volume);
    volume.connect(effectsBus);
    source.start(at, background.from);
    background.playing = { url, source, volume, at };
  }

  private silence(background: Background): void {
    const { playing, from } = background;
    if (!playing || !this.context) {
      return;
    }
    const now = this.context.currentTime;
    const length = FIELD_LOOP.to - FIELD_LOOP.from;
    background.from = FIELD_LOOP.from + ((from - FIELD_LOOP.from + now - playing.at) % length);
    background.playing = null;
    playing.volume.gain.cancelScheduledValues(now);
    playing.volume.gain.setTargetAtTime(0, now, CUT / 4);
    playing.source.stop(now + CUT);
    playing.source.onended = () => playing.volume.disconnect();
  }

  private sample(
    style: SoundStyleId,
    effect: SoundEffect,
    bus: GainNode,
    semitones: number,
    delay: number,
    started: (length: number) => void,
  ): void {
    const context = this.context!;
    const asked = context.currentTime;
    const start = (buffer: AudioBuffer) => {
      const rate = 2 ** (semitones / 12);
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = rate;
      source.connect(bus);
      source.start(Math.max(asked + delay, context.currentTime));
      started(buffer.duration / rate);
    };
    const sound = this.fetch(effectUrl(style, effect));
    if (sound.buffer) {
      start(sound.buffer);
    } else {
      void sound.loading.then((buffer) => {
        if (buffer && context.currentTime - asked <= LATE) {
          start(buffer);
        }
      });
    }
  }

  private async playSamples(listening: Listening): Promise<void> {
    const buffers = await Promise.all(
      SAMPLE_EFFECTS.map((effect) => this.fetch(effectUrl(listening.style, effect)).loading),
    );
    if (this.preview() !== listening) {
      return;
    }
    const context = this.context!;
    let at = context.currentTime;
    for (const buffer of buffers) {
      if (!buffer) {
        continue;
      }
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(this.previewEffectsBus!);
      source.start(at);
      this.sampling.push(source);
      at += buffer.duration + SAMPLE_GAP;
    }
    this.sampleEnd = setTimeout(() => this.stopListening(), (at - context.currentTime) * 1000);
  }

  private stopSample(): void {
    clearTimeout(this.sampleEnd);
    this.sampling.forEach((source) => source.stop());
    this.sampling = [];
  }

  /** Plays the tune of the screen, or the one listened to, and only one at a time */
  private syncMusic(): void {
    if (!this.context) {
      return;
    }
    const { muted, music } = this.state();
    const preview = this.preview();
    let target: { style: SoundStyleId; tune: Music; bus: GainNode } | null = null;
    if (preview) {
      if (!muted && preview.sample !== 'sounds') {
        target = { style: preview.style, tune: preview.sample, bus: this.previewMusicBus! };
      }
    } else {
      const tune = this.held.at(-1)?.music ?? this.page;
      if (tune && !muted && music) {
        target = { style: this.style(), tune, bus: this.musicBus! };
      }
    }
    const key = target && `${preview ? 'preview:' : ''}${target.style}/${target.tune}`;
    if (key === this.wanted) {
      return;
    }
    this.stopMusic();
    this.wanted = key;
    if (target) {
      this.startMusic(key!, target.style, target.tune, target.bus);
    }
  }

  /** The recording of [names] that goes with the intensity: the full one when there is no other */
  private heard(names: string[]): string {
    const full = names.at(-1)!.replace(/-\d$/, '');
    const softer = `${full}-${this.intensity}`;
    return names.includes(softer) ? softer : full;
  }

  private startMusic(key: string, style: SoundStyleId, tune: Music, bus: GainNode): void {
    const from = this.halfway?.key === key ? this.halfway.at : 0;
    // Softer recordings, `<tune>-0` and `<tune>-1`, count once their length is listed
    const names = [`${tune}-0`, `${tune}-1`, tune].filter((name) => name in LOOPS[style]);
    const sounds = names.map((name) => this.fetch(tuneUrl(style, name)));
    this.tunes = [
      ...this.tunes.filter((url) => !names.some((name) => url === tuneUrl(style, name))),
      ...names.map((name) => tuneUrl(style, name)),
    ];
    this.tunes.splice(0, this.tunes.length - TUNES_KEPT).forEach((url) => this.sounds.delete(url));

    const begin = () => {
      if (this.wanted !== key) {
        return;
      }
      const ready = names.flatMap((name, index) => {
        const { buffer } = sounds[index];
        return buffer ? [{ name, buffer }] : [];
      });
      if (!ready.length) {
        this.wanted = null;
        return;
      }
      const context = this.context!;
      // One ends and then the other one comes in
      const replacing = this.quietAt > context.currentTime;
      const at = Math.max(this.quietAt, context.currentTime) + 0.05;
      const output = context.createGain();
      output.connect(bus);
      if (replacing) {
        output.gain.setValueAtTime(0, context.currentTime);
        output.gain.setValueAtTime(0, at);
        output.gain.linearRampToValueAtTime(1, at + FADE);
      }
      const heard = this.heard(ready.map(({ name }) => name));
      const layers = ready.map(({ name, buffer }) => {
        const gain = context.createGain();
        gain.gain.value = name === heard ? 1 : 0;
        gain.connect(output);
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.loopEnd = LOOPS[style][name];
        source.connect(gain);
        source.start(at, ...(from ? [from] : []));
        return { name, source, gain };
      });
      this.playing = { output, layers, key, from, at, loop: LOOPS[style][tune] };
    };

    if (sounds.every(({ buffer }) => buffer)) {
      begin();
    } else {
      void Promise.all(sounds.map(({ loading }) => loading)).then(begin);
    }
  }

  private stopMusic(): void {
    this.wanted = null;
    const playing = this.playing;
    if (!playing || !this.context) {
      return;
    }
    const { gain } = playing.output;
    const now = this.context.currentTime;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(0, now, FADE / 4);
    playing.layers.forEach(({ source }) => source.stop(now + FADE));
    setTimeout(() => playing.output.disconnect(), FADE * 1000);
    this.quietAt = now + FADE;
    this.playing = null;
  }

  private read(): SoundSettings {
    if (!this.isBrowser) {
      return DEFAULT_SOUND_SETTINGS;
    }
    try {
      const stored = JSON.parse(localStorage.getItem(SOUND_SETTINGS_KEY) ?? '{}');
      const flag = (key: 'muted' | 'effects' | 'music') =>
        typeof stored?.[key] === 'boolean' ? stored[key] : DEFAULT_SOUND_SETTINGS[key];
      const volume = Number(stored?.volume);
      return {
        muted: flag('muted'),
        effects: flag('effects'),
        music: flag('music'),
        volume:
          Number.isFinite(volume) && volume >= 0 && volume <= 1
            ? volume
            : DEFAULT_SOUND_SETTINGS.volume,
      };
    } catch {
      return DEFAULT_SOUND_SETTINGS;
    }
  }
}
