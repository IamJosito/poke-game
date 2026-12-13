import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { DestroyRef, inject, Injectable, InjectionToken, PLATFORM_ID, signal } from '@angular/core';
import { Music, musicTones } from './music';
import { SOUND_EFFECTS, SoundEffect } from './sound-effects';
import { duration, Tone, transpose } from './tone';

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

/** The music is softer than the effects, so they are always heard over it */
const MUSIC_LEVEL = 0.45;
/** How much of the music is left while a fanfare plays */
const DUCKED = 0.15;
/** Effects with a tune of their own, which the music makes room for */
const FANFARES: readonly SoundEffect[] = ['caught', 'mineralFound', 'digOver', 'reward'];
/** Seconds of music scheduled ahead of time, so a busy page does not make it stutter */
const LOOKAHEAD = 1;
/** Quietest level a ramp can reach: exponential ramps never get to zero */
const SILENCE = 0.0001;

interface Playing {
  music: Music;
  output: GainNode;
  timer: ReturnType<typeof setTimeout> | undefined;
}

/**
 * Sound effects and music, made by a small synthesizer with the Web Audio API. Nothing
 * sounds until the player taps or presses a key, as browsers require, and nothing at all
 * on the server. Buttons and links make a sound on their own: `data-sound` picks another
 * effect and `data-silent` leaves an element quiet.
 */
@Injectable({ providedIn: 'root' })
export class SoundService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly document = inject(DOCUMENT);
  private readonly createContext = inject(AUDIO_CONTEXT);

  private readonly state = signal<SoundSettings>(this.read());
  readonly settings = this.state.asReadonly();

  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private effectsBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  /** The tune of the current screen, which waits for the first tap */
  private wanted: Music | null = null;
  private playing: Playing | null = null;

  constructor() {
    if (!this.isBrowser) {
      return;
    }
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
      this.stopMusic();
      void this.context?.close();
    });
  }

  update(changes: Partial<SoundSettings>): void {
    this.state.update((settings) => ({ ...settings, ...changes }));
    if (this.isBrowser) {
      localStorage.setItem(SOUND_SETTINGS_KEY, JSON.stringify(this.state()));
    }
    this.applyLevels();
    this.syncMusic();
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
    const tones = transpose(SOUND_EFFECTS[effect], semitones);
    const start = this.context.currentTime + 0.01 + delay;
    tones.forEach((tone) => this.schedule(tone, start, this.effectsBus!));
    if (FANFARES.includes(effect)) {
      this.duck(delay + duration(tones));
    }
  }

  /** The music goes quiet for a moment of suspense, and comes back after it */
  hush(seconds: number): void {
    this.duck(seconds, 0);
  }

  /** The tune for the current screen, or none */
  playMusic(music: Music | null): void {
    this.wanted = music;
    this.syncMusic();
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
    void context.resume();
    this.applyLevels();
    this.syncMusic();
  }

  private onClick(event: Event): void {
    const target = event.target instanceof Element ? event.target : null;
    const element = target?.closest('button, a[href], summary, [data-sound]');
    if (!element || element.closest('[data-silent]')) {
      return;
    }
    const effect = element.getAttribute('data-sound');
    this.play(effect && effect in SOUND_EFFECTS ? (effect as SoundEffect) : 'select');
  }

  private applyLevels(): void {
    const { muted, effects, music, volume } = this.state();
    this.level(this.master, muted ? 0 : volume);
    this.level(this.effectsBus, effects ? 1 : 0);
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

  /** Plays the tune of the screen, unless the music is off, and only one at a time */
  private syncMusic(): void {
    const { muted, music } = this.state();
    const target = muted || !music ? null : this.wanted;
    if (!this.context || this.playing?.music === target) {
      return;
    }
    this.stopMusic();
    if (target) {
      this.startMusic(target);
    }
  }

  private startMusic(music: Music): void {
    const context = this.context!;
    const output = context.createGain();
    output.connect(this.musicBus!);
    const { tones, length } = musicTones(music);
    const playing: Playing = { music, output, timer: undefined };
    // Each pass is scheduled a little before the previous one ends
    const pass = (start: number) => {
      tones.forEach((tone) => this.schedule(tone, start, output));
      const next = start + length;
      const wait = (next - context.currentTime - LOOKAHEAD) * 1000;
      playing.timer = setTimeout(
        () => pass(Math.max(next, context.currentTime + 0.05)),
        Math.max(0, wait),
      );
    };
    pass(context.currentTime + 0.1);
    this.playing = playing;
  }

  private stopMusic(): void {
    const playing = this.playing;
    if (!playing || !this.context) {
      return;
    }
    clearTimeout(playing.timer);
    // Fades out, then lets go of the notes already scheduled
    playing.output.gain.setTargetAtTime(0, this.context.currentTime, 0.05);
    setTimeout(() => playing.output.disconnect(), 400);
    this.playing = null;
  }

  private schedule(tone: Tone, start: number, output: AudioNode): void {
    const context = this.context!;
    const begin = start + tone.at;
    const end = begin + tone.length;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(SILENCE, begin);
    envelope.gain.linearRampToValueAtTime(tone.volume, begin + 0.005);
    envelope.gain.exponentialRampToValueAtTime(SILENCE, end);

    let source: AudioScheduledSourceNode;
    if (tone.wave === 'noise') {
      const noise = context.createBufferSource();
      noise.buffer = this.noise();
      source = noise;
    } else {
      const oscillator = context.createOscillator();
      oscillator.type = tone.wave;
      oscillator.frequency.setValueAtTime(tone.frequency, begin);
      if (tone.to) {
        oscillator.frequency.exponentialRampToValueAtTime(tone.to, end);
      }
      source = oscillator;
    }
    source.connect(envelope);
    envelope.connect(output);
    source.start(begin);
    source.stop(end + 0.02);
  }

  /** A second of white noise, made once and shared by every hit */
  private noise(): AudioBuffer {
    if (!this.noiseBuffer) {
      const { sampleRate } = this.context!;
      this.noiseBuffer = this.context!.createBuffer(1, sampleRate, sampleRate);
      const samples = this.noiseBuffer.getChannelData(0);
      for (let index = 0; index < samples.length; index++) {
        samples[index] = Math.random() * 2 - 1;
      }
    }
    return this.noiseBuffer;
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
