import { PLATFORM_ID } from '@angular/core';
import { existsSync } from 'node:fs';
import { TestBed } from '@angular/core/testing';
import { SOUND_STYLE_IDS } from '../models/trainer.model';
import { GuestProgressService } from '../services/guest-progress.service';
import { ASH_SESSION, storeSession } from '../testing/session';
import { FakeAudioContext, soundProviders } from '../testing/audio';
import { FIELD_SOUNDS } from './field-sounds';
import loops from './loops.json';
import { MOVE_SOUNDS } from './move-sounds';
import { SOUND_EFFECTS } from './sound-effects';
import { SAMPLE_EFFECTS, SOUND_LOADER, SOUND_SETTINGS_KEY, SoundService } from './sound.service';

describe('SoundService', () => {
  afterEach(() => {
    localStorage.clear();
    vi.useRealTimers();
  });

  function setup({
    platform = 'browser',
    audio = true,
    missing = [] as string[],
  }: { platform?: string; audio?: boolean; missing?: string[] } = {}) {
    const fake = soundProviders({ audio, missing });
    TestBed.configureTestingModule({
      providers: [{ provide: PLATFORM_ID, useValue: platform }, ...fake.providers],
    });
    const sound = TestBed.inject(SoundService);
    TestBed.tick();
    return { sound, ...fake };
  }

  const tap = () => document.dispatchEvent(new Event('pointerdown'));
  /** Lets the downloads and the decoding finish */
  const loaded = async () => {
    for (let turn = 0; turn < 20; turn++) {
      await Promise.resolve();
    }
  };
  const tunesAsked = (urls: string[]) => urls.filter((url) => !url.includes('/fx/'));

  async function started(options: Parameters<typeof setup>[0] = {}) {
    const result = setup(options);
    tap();
    await loaded();
    return result;
  }

  /** Clicks a new element in the page, and the effects that sounded */
  function click(html: string, context: FakeAudioContext): string[] {
    const host = document.createElement('div');
    host.innerHTML = html;
    document.body.appendChild(host);
    const before = context.sources.length;
    (host.querySelector('[data-target]') as HTMLElement).click();
    host.remove();
    return context.sources.slice(before).map((source) => source.buffer!.url);
  }

  it('has every effect, tune and cassette of every pack', () => {
    for (const style of SOUND_STYLE_IDS) {
      const files = [
        ...[...SOUND_EFFECTS, ...MOVE_SOUNDS, ...Object.values(FIELD_SOUNDS)].map(
          (effect) => `fx/${effect}.mp3`,
        ),
        ...Object.keys(loops[style]).map((tune) => `${tune}.mp3`),
        'tape.png',
      ];
      expect(files.filter((file) => !existsSync(`public/assets/sound/${style}/${file}`))).toEqual(
        [],
      );
    }
  });

  it('names the sounds of the moves unlike any other, whatever the case', () => {
    const names = [...SOUND_EFFECTS, ...MOVE_SOUNDS].map((name) => name.toLowerCase());
    expect(MOVE_SOUNDS).toHaveLength(53);
    expect(new Set(names).size).toBe(names.length);
  });

  it('downloads the sounds of the moves only for the battles that use them', async () => {
    const { sound, urls } = setup();
    sound.prepareMoves(['typeFire']);
    expect(urls).toEqual([]);

    tap();
    await loaded();
    sound.prepareMoves(['typeFire', 'bite']);

    expect(urls.filter((url) => /typeFire|bite|punch/.test(url))).toEqual([
      'assets/sound/aventura/fx/typeFire.mp3',
      'assets/sound/aventura/fx/bite.mp3',
    ]);
  });

  it('keeps the pitch of a move at any speed, and only cuts its tail', async () => {
    const { sound, context } = await started();
    sound.prepareMoves(['typeFire']);
    await loaded();

    sound.playMove('typeFire');
    sound.playMove('typeFire', 2);

    const [normal, fast] = context.sources.slice(-2);
    const [whole, cut] = context.gains.slice(-2);
    expect([normal.start.mock.calls, fast.start.mock.calls]).toEqual([[[10, 0, 2]], [[10, 0, 1]]]);
    expect([normal.playbackRate.value, fast.playbackRate.value]).toEqual([1, 1]);
    expect([whole.gain.calls, cut.gain.calls]).toEqual([
      [],
      [
        ['set', 1, 10.7],
        ['linear', 0, 11],
      ],
    ]);
  });

  it('silences a move that ends before its sound, even one still on its way', async () => {
    const { sound, context } = await started();
    const before = context.sources.length;

    sound.playMove('typeFire')();
    await loaded();
    expect(context.sources).toHaveLength(before);

    const stop = sound.playMove('typeFire');
    stop();
    stop();
    expect(context.sources.at(-1)!.stop.mock.calls).toEqual([[10.08]]);

    sound.playMove('bite');
    await loaded();
    expect(context.sources.at(-1)!.buffer!.url).toContain('bite');
  });

  it('stops the sound of a move under something else, and goes on from where it was', async () => {
    const { sound, context } = await started();
    await loaded();
    sound.playMove('typeFire')();
    await loaded();
    const stop = sound.playMove('typeFire', 2);
    const over = sound.playMove('typeFire');
    const [move, other] = context.sources.slice(-2);
    context.currentTime += 0.25;
    over();

    const back = sound.standBy();
    expect(move.stop.mock.calls).toEqual([[]]);
    expect(other.stop).toHaveBeenCalledTimes(1);
    const before = context.sources.length;
    // One that is played over the page is not of the page
    sound.playMove('typeFire');
    expect(context.sources).toHaveLength(before + 1);

    context.currentTime += 60;
    back();
    expect(context.sources).toHaveLength(before + 2);
    // At double speed only the first of its two seconds is heard
    expect(context.sources.at(-1)!.start.mock.calls).toEqual([[70.25, 0.25, 0.75]]);
    stop();
    expect(context.sources.at(-1)!.stop.mock.calls).toEqual([[70.33]]);
  });

  it('neither repeats a move that had ended, nor loses one on its way', async () => {
    const { sound, context } = await started();
    sound.playMove('typeFire');
    await loaded();
    const ended = context.sources.at(-1)! as unknown as AudioBufferSourceNode;
    ended.onended!(new Event('ended'));
    sound.playMove('bite');
    const before = context.sources.length;

    const back = sound.standBy();
    await loaded();
    expect(context.sources).toHaveLength(before);
    back();
    expect(context.sources).toHaveLength(before + 1);
    expect(context.sources.at(-1)!.buffer!.url).toContain('bite');
  });

  it('is quiet in the moves when the effects are off', async () => {
    const { sound, context } = await started();
    const before = context.sources.length;
    sound.update({ effects: false });

    sound.playMove('typeFire')();
    await loaded();

    expect(context.sources).toHaveLength(before);
  });

  it('has the same tunes in every pack', () => {
    const tunes = Object.keys(loops.aventura);
    expect(tunes).toContain('friend');
    for (const style of SOUND_STYLE_IDS) {
      expect(Object.keys(loops[style])).toEqual(tunes);
    }
  });

  it('downloads nothing until the first tap, then only the effects of the pack', async () => {
    const { sound, context, create, urls } = setup();
    sound.play('select');
    sound.playMusic('menu');
    expect(create).not.toHaveBeenCalled();
    expect(urls).toEqual([]);

    tap();
    tap();
    await loaded();

    expect(create).toHaveBeenCalledTimes(1);
    expect(urls.filter((url) => url.includes('/fx/'))).toEqual(
      SOUND_EFFECTS.map((effect) => `assets/sound/aventura/fx/${effect}.mp3`),
    );
    expect(tunesAsked(urls)).toEqual(['assets/sound/aventura/menu.mp3']);
  });

  it('loops the tune of the screen at its exact length, with the starting volumes', async () => {
    const { sound, context } = await started();
    sound.playMusic('menu');
    await loaded();

    const { master, effects, music } = context.buses();
    expect([master.gain.target(), effects.gain.target(), music.gain.target()]).toEqual([
      0.6, 0.385, 0.13,
    ]);
    const [tune] = context.loops();
    expect(tune.buffer!.url).toBe('assets/sound/aventura/menu.mp3');
    expect([tune.loopEnd, tune.start.mock.calls]).toEqual([loops.aventura.menu, [[10.05]]]);
    expect(context.loops()).toHaveLength(1);
  });

  it('lets one tune fade out before the next one comes in', async () => {
    vi.useFakeTimers();
    const { sound, context } = await started();
    sound.playMusic('pokedex');
    await loaded();
    const first = context.outputs().at(-1)!;
    sound.playMusic('pokedex');

    sound.playMusic('shop');
    await loaded();

    const [old, next] = context.loops();
    expect(context.loops()).toHaveLength(2);
    expect(old.stop).toHaveBeenCalledWith(10.4);
    expect(first.gain.calls).toEqual([
      ['cancel', 10],
      ['target', 0, 10, 0.1],
    ]);
    expect(next.start.mock.calls[0][0]).toBeCloseTo(10.45);
    expect(context.outputs().at(-1)!.gain.calls).toMatchSnapshot();
    vi.advanceTimersByTime(400);
    expect(first.disconnect).toHaveBeenCalled();

    sound.playMusic(null);
    expect(next.stop).toHaveBeenCalled();
  });

  it('only starts the last tune asked for', async () => {
    const { sound, context } = await started();
    sound.playMusic('pokedex');
    sound.playMusic('shop');
    await loaded();
    expect(context.loops().map((tune) => tune.buffer!.url)).toEqual([
      'assets/sound/aventura/shop.mp3',
    ]);
  });

  it('keeps only the last tunes decoded', async () => {
    const { sound, urls } = await started();
    for (const tune of ['menu', 'shop', 'idle', 'farm', 'farm', 'menu'] as const) {
      sound.playMusic(tune);
      await loaded();
    }
    expect(tunesAsked(urls).map((url) => url.split('/').at(-1))).toEqual([
      'menu.mp3',
      'shop.mp3',
      'idle.mp3',
      'farm.mp3',
      'menu.mp3',
    ]);
  });

  it('plays the tune of a minigame over the one of the page until it lets go', async () => {
    const { sound, context } = await started();
    sound.playMusic('arcade');
    await loaded();
    const release = sound.holdMusic('lights');
    await loaded();
    sound.playMusic('menu');
    release();
    await loaded();
    expect(context.loops().map((tune) => tune.buffer!.url.split('/').at(-1))).toEqual([
      'arcade.mp3',
      'lights.mp3',
      'menu.mp3',
    ]);
  });

  it('stops the tune under something else, and goes on from where it was', async () => {
    const { sound, context } = await started();
    const tune = () => context.loops().at(-1)!;
    sound.playMusic('arcade');
    const release = sound.holdMusic('lights');
    await loaded();
    const [startedAt] = tune().start.mock.calls[0];
    context.currentTime = startedAt + 5;

    const back = sound.standBy();
    await loaded();
    expect(tune().stop).toHaveBeenCalled();
    const before = context.loops().length;
    // What is over the page has its own music
    const over = sound.holdMusic('evolution');
    await loaded();
    expect(tune().buffer!.url).toContain('evolution');
    over();
    await loaded();
    expect(context.loops()).toHaveLength(before + 1);

    context.currentTime += 60;
    back();
    await loaded();
    expect(tune().buffer!.url).toContain('lights');
    expect(tune().start.mock.calls[0][1]).toBeCloseTo(5);
    // And then the one of the page, from the start
    release();
    await loaded();
    expect(tune().buffer!.url).toContain('arcade');
    expect(tune().start.mock.calls[0]).toHaveLength(1);
  });

  it('forgets a tune that ends while the page waits', async () => {
    const { sound, context } = await started();
    const release = sound.holdMusic('lights');
    await loaded();
    const back = sound.standBy();
    release();
    sound.playMusic('shop');
    back();
    await loaded();
    expect(context.loops().at(-1)!.buffer!.url).toContain('shop');
  });

  it('keeps the full throw tune at any intensity while it has no softer recordings', async () => {
    const { sound, context, urls } = await started();
    sound.playMusic('throw');
    sound.setIntensity(1);
    await loaded();

    expect(tunesAsked(urls)).toEqual(['assets/sound/aventura/throw.mp3']);
    const gain = context.outputs().at(-1)!;
    expect(context.gains.find((node) => node.outputs[0] === gain)!.gain.value).toBe(1);
  });

  it('crosses over between the recordings of each intensity, all in time', async () => {
    const lengths = loops.aventura as Record<string, number>;
    lengths['throw-0'] = lengths['throw-1'] = lengths['throw'];
    try {
      const { sound, context } = await started();
      sound.playMusic('throw');
      await loaded();

      const output = context.outputs().at(-1)!;
      const layers = context.gains.filter((node) => node.outputs[0] === output);
      expect(context.loops().map((tune) => tune.start.mock.calls[0][0])).toEqual([
        10.05, 10.05, 10.05,
      ]);
      expect(layers.map((layer) => layer.gain.value)).toEqual([1, 0, 0]);

      sound.setIntensity(2);
      expect(layers.map((layer) => layer.gain.calls.at(-1))).toEqual([
        ['linear', 0, 10.4],
        ['linear', 0, 10.4],
        ['linear', 1, 10.4],
      ]);
    } finally {
      delete lengths['throw-0'];
      delete lengths['throw-1'];
    }
  });

  it('is silent when a file does not arrive, and asks for it again the next time', async () => {
    const { sound, context, urls } = await started({
      missing: ['aventura/menu.mp3', 'aventura/fx/select.mp3'],
    });
    sound.playMusic('menu');
    sound.play('select');
    await loaded();
    expect(context.sources).toHaveLength(0);

    sound.update({ volume: 0.5 });
    await loaded();
    expect(tunesAsked(urls)).toHaveLength(2);
  });

  it('plays effects higher or later, and lowers the music for the fanfares', async () => {
    const { sound, context } = await started();

    sound.play('goodThrow', 12, 0.5);
    const source = context.sources.at(-1)!;
    expect([source.playbackRate.value, source.start.mock.calls]).toEqual([2, [[10.5]]]);

    sound.play('caught');
    const ducked = () => context.buses().music.gain.calls.slice(-2);
    expect(ducked()).toEqual([
      ['target', 0.13 * 0.15, 10, 0.05],
      ['target', 0.13, 12, 0.3],
    ]);

    sound.hush(3);
    expect(ducked().map(([, value, at]) => [value, at])).toEqual([
      [0, 10],
      [0.13, 13],
    ]);
  });

  it('drops an effect that arrives too late', async () => {
    const { sound, context } = setup();
    tap();
    sound.play('select');
    context.currentTime += 5;
    await loaded();
    expect(context.sources).toHaveLength(0);
  });

  it('sounds the buttons and links of the page, unless they ask for silence', async () => {
    const { context } = await started();
    const fx = (name: string) => [`assets/sound/aventura/fx/${name}.mp3`];
    expect(click('<button data-target>Go</button>', context)).toEqual(fx('select'));
    expect(click('<a href="#" data-target data-sound="back">Back</a>', context)).toEqual(
      fx('back'),
    );
    expect(click('<a href="#" data-target data-sound="nope">?</a>', context)).toEqual(fx('select'));
    expect(click('<div data-silent><button data-target>Ball</button></div>', context)).toEqual([]);
    expect(click('<p data-target>Text</p>', context)).toEqual([]);
  });

  it('changes music and effects as soon as another pack is chosen', async () => {
    const { sound, context, urls } = await started();
    sound.playMusic('menu');
    await loaded();
    urls.length = 0;

    TestBed.inject(GuestProgressService).setTrainer({ soundStyle: 'neon' });
    TestBed.tick();
    await loaded();

    expect(sound.style()).toBe('neon');
    expect(urls.every((url) => url.startsWith('assets/sound/neon/'))).toBe(true);
    expect(context.loops().at(-1)!.buffer!.url).toBe('assets/sound/neon/menu.mp3');
    sound.play('select');
    expect(context.sources.at(-1)!.buffer!.url).toBe('assets/sound/neon/fx/select.mp3');
  });

  describe('of a weather or a terrain', () => {
    const RAIN = 'assets/sound/aventura/fx/fieldRain.mp3';
    const heard = (context: FakeAudioContext) =>
      context.loops().filter((source) => !source.stop.mock.calls.length);

    it('is downloaded when it starts, goes round and follows how strong it is', async () => {
      const { sound, context, urls } = await started();
      expect(urls).not.toContain(RAIN);

      const rain = sound.playField('fieldRain');
      rain.level(0.5);
      await loaded();

      expect(urls.filter((url) => url === RAIN)).toHaveLength(1);
      const [source] = context.loops();
      expect(source).toMatchObject({ loopStart: 0.2, loopEnd: 6.2 });
      expect(source.start).toHaveBeenCalledWith(10, 0.2);
      const volume = context.gains.at(-1)!;
      expect(volume.outputs).toEqual([context.buses().effects]);
      expect(volume.gain.target()).toBe(0.5);
      rain.level(2);
      rain.level(1);
      expect(volume.gain.calls.filter(([kind]) => kind === 'target')).toHaveLength(2);

      rain.stop();
      rain.stop();
      expect(source.stop).toHaveBeenCalledTimes(1);
      expect(volume.gain.target()).toBe(0);
    });

    it('waits for the first tap, and for the page when something is over it', async () => {
      const { sound, context } = setup();
      const rain = sound.playField('fieldRain');
      rain.level(1);
      await loaded();
      tap();
      await loaded();
      expect(heard(context)).toHaveLength(1);

      context.currentTime = 18;
      const back = sound.standBy();
      expect(heard(context)).toHaveLength(0);
      back();
      expect(heard(context)).toHaveLength(1);
      // It goes on from where it was: 8 seconds are a round of 6 and 2 more
      expect(context.loops().at(-1)!.start.mock.calls[0][1]).toBeCloseTo(2.2);
      TestBed.resetTestingModule();
      expect(heard(context)).toHaveLength(0);
    });

    it('is off with the effects and changes with the pack', async () => {
      const { sound, context, urls } = await started();
      sound.update({ effects: false });
      const rain = sound.playField('fieldRain');
      await loaded();
      expect(urls).not.toContain(RAIN);

      sound.update({ effects: true });
      await loaded();
      expect(heard(context)).toHaveLength(1);
      TestBed.inject(GuestProgressService).setTrainer({ soundStyle: 'neon' });
      TestBed.tick();
      await loaded();
      expect(heard(context).map((source) => source.buffer!.url)).toEqual([
        'assets/sound/neon/fx/fieldRain.mp3',
      ]);
      sound.update({ muted: true });
      expect(heard(context)).toHaveLength(0);
      rain.stop();
    });

    it('stays silent when its file is missing or it ends before it arrives', async () => {
      const { sound, context } = await started({ missing: ['fieldSnow.mp3'] });
      sound.playField('fieldSnow').level(1);
      sound.playField('fieldRain').stop();
      await loaded();
      expect(context.loops()).toHaveLength(0);
    });
  });

  it('takes the pack of the account, and Aventura for one it does not know', () => {
    storeSession({ ...ASH_SESSION, user: { ...ASH_SESSION.user, soundStyle: 'calma' } });
    expect(setup().sound.style()).toBe('calma');
    TestBed.resetTestingModule();
    storeSession({ ...ASH_SESSION, user: { ...ASH_SESSION.user, soundStyle: 'polka' } });
    expect(setup().sound.style()).toBe('aventura');
  });

  it('plays a sample of another pack instead of the music of the page', async () => {
    const { sound, context, urls } = await started();
    sound.playMusic('shop');
    await loaded();
    urls.length = 0;

    sound.listen('calma', 'trainer');
    await loaded();
    expect(sound.listening()).toEqual({ style: 'calma', sample: 'trainer' });
    expect(urls).toEqual(['assets/sound/calma/trainer.mp3']);
    expect(context.loops().at(-1)!.buffer!.url).toBe('assets/sound/calma/trainer.mp3');

    sound.stopListening();
    sound.stopListening();
    await loaded();
    expect(sound.listening()).toBeNull();
    expect(context.loops().at(-1)!.buffer!.url).toBe('assets/sound/aventura/shop.mp3');
  });

  it('plays a few effects in a row as a sample, and ends after them', async () => {
    vi.useFakeTimers();
    const { sound, context, urls } = await started();
    urls.length = 0;

    sound.listen('neon', 'sounds');
    await loaded();

    expect(urls).toEqual(SAMPLE_EFFECTS.map((effect) => `assets/sound/neon/fx/${effect}.mp3`));
    expect(context.sources.map((source) => source.start.mock.calls[0][0])).toEqual([
      10, 12.25, 14.5, 16.75,
    ]);
    vi.advanceTimersByTime(9000);
    expect(sound.listening()).toBeNull();
    expect(context.sources.every((source) => source.stop.mock.calls.length)).toBe(true);
  });

  it('forgets the sample effects when something else is listened to', async () => {
    const { sound, context } = await started();
    sound.listen('neon', 'sounds');
    sound.listen('neon', 'menu');
    await loaded();
    expect(context.sources.map((source) => source.buffer!.url)).toEqual([
      'assets/sound/neon/menu.mp3',
    ]);
  });

  it('mutes, turns off each part and remembers the choice', async () => {
    const { sound, context, urls } = await started();
    sound.playMusic('throw');
    await loaded();

    sound.update({ effects: false });
    const before = context.sources.length;
    sound.play('select');
    expect(context.sources).toHaveLength(before);
    expect(context.buses().effects.gain.target()).toBe(0);

    sound.update({ muted: true, volume: 0.3 });
    expect(context.buses().master.gain.target()).toBe(0);
    expect(context.loops()[0].stop).toHaveBeenCalled();
    const asked = urls.length;
    sound.listen('calma', 'menu');
    await loaded();
    expect(urls).toHaveLength(asked);
    expect(JSON.parse(localStorage.getItem(SOUND_SETTINGS_KEY)!)).toEqual({
      muted: true,
      effects: false,
      music: true,
      volume: 0.3,
    });

    sound.stopListening();
    sound.update({ muted: false, music: false });
    expect(context.buses().music.gain.target()).toBe(0);
  });

  it('pauses with the page, wakes up on the next tap and closes with the app', async () => {
    const { context } = await started();
    const visibility = vi.spyOn(document, 'visibilityState', 'get');
    visibility.mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(context.suspend).toHaveBeenCalled();
    visibility.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    context.state = 'suspended';
    document.dispatchEvent(new KeyboardEvent('keydown'));
    expect(context.resume).toHaveBeenCalledTimes(3);
    visibility.mockRestore();

    TestBed.resetTestingModule();
    expect(context.close).toHaveBeenCalled();
    expect(click('<button data-target>Go</button>', context)).toEqual([]);
  });

  it('does nothing in a browser without Web Audio', () => {
    const { sound, urls } = setup({ audio: false });
    tap();
    sound.play('select');
    sound.listen('calma', 'sounds');
    expect(urls).toEqual([]);
  });

  it('reads the stored choice and ignores what makes no sense', () => {
    localStorage.setItem(SOUND_SETTINGS_KEY, '{"muted":true,"effects":"no","volume":4}');
    expect(setup().sound.settings()).toEqual({
      muted: true,
      effects: true,
      music: true,
      volume: 0.6,
    });
    TestBed.resetTestingModule();
    localStorage.setItem(SOUND_SETTINGS_KEY, '{broken');
    expect(setup().sound.settings().volume).toBe(0.6);
  });

  it('never sounds on the server', () => {
    localStorage.setItem(SOUND_SETTINGS_KEY, '{"muted":true}');
    const { sound, create } = setup({ platform: 'server' });
    sound.update({ volume: 0.1 });
    tap();
    expect(create).not.toHaveBeenCalled();
    expect(localStorage.getItem(SOUND_SETTINGS_KEY)).toBe('{"muted":true}');
  });

  it('downloads files with fetch, and fails on an answer that is not one', async () => {
    TestBed.configureTestingModule({});
    const download = TestBed.inject(SOUND_LOADER);
    const data = new ArrayBuffer(2);
    const request = vi.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => data });
    vi.stubGlobal('fetch', request);
    await expect(download('a.mp3')).resolves.toBe(data);
    request.mockResolvedValue({ ok: false, status: 404 });
    await expect(download('a.mp3')).rejects.toThrow('404');
    vi.unstubAllGlobals();
  });
});
