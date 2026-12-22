import { TestBed } from '@angular/core/testing';
import { LanguageService } from '../../services/language.service';
import { SoundService } from '../../sound/sound.service';
import { snapshotHtml } from '../../testing/html';
import { MusicShelfComponent, SoundPack } from './music-shelf';

const PACKS: SoundPack[] = [
  { id: 'aventura', name: 'Adventure', description: 'Flute', price: 0, state: 'inUse' },
  { id: 'calma', name: 'Calm', description: 'Piano', price: 5000, state: 'add' },
  { id: 'neon', name: 'Neon', description: 'Synths', price: 5000, state: 'use' },
];

describe('MusicShelfComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup() {
    TestBed.inject(LanguageService).use('en');
    const fixture = TestBed.createComponent(MusicShelfComponent);
    fixture.componentRef.setInput('packs', PACKS);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const pressed: string[] = [];
    fixture.componentInstance.pressed.subscribe((id) => pressed.push(id));
    const sound = TestBed.inject(SoundService);
    const click = async (selector: string) => {
      element.querySelector<HTMLButtonElement>(selector)!.click();
      await fixture.whenStable();
    };
    const text = (selector: string) =>
      element.querySelector(selector)!.textContent!.replace(/\s+/g, ' ').trim();
    return { fixture, element, sound, click, text, pressed };
  }

  it('shows the player of the pack worn and a card for each pack', async () => {
    const { element, text } = await setup();

    expect(text('[data-listening]')).toBe('Listening to Adventure');
    expect(text('[data-sample-short]')).toBe('Home sample');
    expect(element.querySelector('.playing')).toBeNull();
    expect(text('[data-pack="aventura"] [data-price]')).toBe('Yours');
    expect(text('[data-pack="calma"] [data-price]')).toBe('₽5,000');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('listens to a pack, marks it and stops', async () => {
    const { element, sound, click, text } = await setup();

    await click('[data-pack="calma"] [data-listen]');
    expect(sound.listening()).toEqual({ style: 'calma', sample: 'menu' });
    expect(text('[data-listening]')).toBe('Listening to Calm');
    expect(text('[data-pack="calma"] [data-listen]')).toBe('Stop');
    expect(element.querySelector('[data-pack="calma"]')!.classList).toContain('pg-sel');
    expect(element.querySelector('.playing')).not.toBeNull();

    await click('[data-segment="trainer"]');
    expect(sound.listening()).toEqual({ style: 'calma', sample: 'trainer' });
    expect(text('[data-sample-long]')).toContain('Battle sample');

    await click('[data-pack="calma"] [data-listen]');
    expect(sound.listening()).toBeNull();
  });

  it('passes on the button of a pack, and stops listening when it leaves', async () => {
    const { fixture, sound, click, pressed } = await setup();

    await click('[data-pack="neon"] [data-state="use"]');
    expect(pressed).toEqual(['neon']);

    await click('[data-pack="neon"] [data-listen]');
    fixture.destroy();
    expect(sound.listening()).toBeNull();
  });
});
