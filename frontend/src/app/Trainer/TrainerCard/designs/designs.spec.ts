import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { snapshotHtml } from '../../../testing/html';
import { CardDesign, TrainerCardData } from './card-design';
import { ClassicCardComponent } from './classic-card';
import { CollectorCardComponent } from './collector-card';
import { HologramCardComponent } from './hologram-card';
import { JournalCardComponent } from './journal-card';
import { LeaguePassCardComponent } from './league-pass-card';
import { PassportCardComponent } from './passport-card';
import { PixelCardComponent } from './pixel-card';

const TEAM = [
  { id: 25, name: 'Pikachu', spriteUrl: '/sprites/25.png' },
  { id: 6, name: 'Charizard', spriteUrl: '/sprites/6.png' },
  { id: 9, name: 'Blastoise', spriteUrl: '/sprites/9.png' },
  { id: 3, name: 'Venusaur', spriteUrl: '/sprites/3.png' },
  { id: 94, name: 'Gengar', spriteUrl: '/sprites/94.png' },
  { id: 54, name: 'Psyduck', spriteUrl: '/sprites/54.png' },
];

const VETERAN: TrainerCardData = {
  name: 'Ash',
  trainerId: '000042',
  money: 12450,
  caught: 6,
  total: 151,
  startedAt: '12/01/2026',
  sprite: { url: '/assets/trainers/brendan.png', name: 'Brendan', artist: 'hyo-oppa' },
  team: TEAM,
  medals: [1, 2, 3],
  hall: '01/02/2027 · ×2',
};

const NEWCOMER: TrainerCardData = {
  name: 'Guest trainer',
  trainerId: '000000',
  money: 0,
  caught: 0,
  total: 151,
  startedAt: null,
  sprite: { url: '/assets/trainers/red.png', name: 'Red', artist: null },
  team: [],
  medals: [],
  hall: null,
};

const DESIGNS: [string, Type<CardDesign>][] = [
  ['classic', ClassicCardComponent],
  ['journal', JournalCardComponent],
  ['passport', PassportCardComponent],
  ['pixel', PixelCardComponent],
  ['league-pass', LeaguePassCardComponent],
  ['hologram', HologramCardComponent],
  ['collector', CollectorCardComponent],
];

function render(design: Type<CardDesign>, data: TrainerCardData) {
  TestBed.configureTestingModule({
    providers: [provideRouter([{ path: 'battles', children: [] }])],
  });
  const fixture = TestBed.createComponent(design);
  fixture.componentRef.setInput('data', data);
  fixture.detectChanges();
  const changeCharacter = vi.fn();
  const leave = vi.fn();
  fixture.componentInstance.changeCharacter.subscribe(changeCharacter);
  fixture.componentInstance.leave.subscribe(leave);
  const element = fixture.nativeElement as HTMLElement;
  return { fixture, element, changeCharacter, leave };
}

describe('trainer card designs', () => {
  it('draws the iridescent card: the classic one with its colours, sheen and stars', () => {
    const { fixture, element } = render(ClassicCardComponent, VETERAN);
    fixture.componentRef.setInput('iridescent', true);
    fixture.detectChanges();

    const card = element.querySelector('article')!;
    expect(card.dataset['layout']).toBe('iridescent');
    expect(card.classList).toContain('iri');
    expect(card.classList).toContain('pg-shine');
    expect(card.querySelectorAll('svg.star')).toHaveLength(4);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('pins the stars of the iridescent card to its margins and corners', () => {
    const { fixture, element } = render(ClassicCardComponent, VETERAN);
    fixture.componentRef.setInput('iridescent', true);
    fixture.detectChanges();

    const stars = [...element.querySelectorAll<SVGElement>('svg.star')];
    // One on the frame of the scene, the others straight on the card, over no block of it
    expect(stars.map((star) => [star.getAttribute('class'), star.parentElement!.tagName])).toEqual([
      ['star star--scene', 'DIV'],
      ['star star--right', 'ARTICLE'],
      ['star star--corner', 'ARTICLE'],
      ['star star--left', 'ARTICLE'],
    ]);
    expect(stars[0].parentElement!.classList).toContain('scene');
    // No place worked out from the size of the card, and each one fits in the 18px margin
    for (const star of stars) {
      expect(star.style.left + star.style.top).toBe('');
      expect(Number(star.getAttribute('width'))).toBeLessThanOrEqual(16);
    }
  });

  it('gives the iridescent card its own faint and seldom sheen, still with less motion', () => {
    render(ClassicCardComponent, VETERAN);
    const css = [...document.querySelectorAll('style')]
      .map((style) => style.textContent)
      .join('')
      .replace(/\s+/g, ' ');

    expect(css).toMatch(/rgba\(255, 255, 255, 0?\.32\)/);
    expect(css).toMatch(/animation: [\w-]*iri-sheen 12s ease-in-out infinite/);
    expect(css).toMatch(
      /prefers-reduced-motion: ?reduce[^{]*\{ ?\.iri[^{]*::?after ?\{ ?animation: none/,
    );
  });

  it.each(DESIGNS)('shows the %s card of a friend with nothing to press', (_, design) => {
    const { fixture, element } = render(design, NEWCOMER);
    expect(element.querySelector('[data-testid="change-character"] img')).not.toBeNull();

    fixture.componentRef.setInput('readOnly', true);
    fixture.detectChanges();

    expect(element.querySelector('.card-who--still img')!.getAttribute('alt')).toBe('Red');
    expect(element.querySelector('.card-who-pen')).toBeNull();
    expect(element.querySelectorAll('button, a')).toHaveLength(0);
  });

  it.each(DESIGNS)('leaves the money out of the %s card, with its label', (_, design) => {
    const { fixture, element } = render(design, VETERAN);
    // The label is the only text, besides the amount, that goes away
    const texts = () =>
      [...element.querySelectorAll('dt, dd, .pg-kv > *')].map((part) => part.textContent!.trim());
    const all = texts();
    const amount = all.indexOf('₽12,450');
    expect(amount).toBeGreaterThan(0);

    fixture.componentRef.setInput('data', { ...VETERAN, money: null });
    fixture.detectChanges();

    expect(element.textContent).not.toContain('₽');
    expect(texts()).toEqual([...all.slice(0, amount - 1), ...all.slice(amount + 1)]);
  });

  it('tells the data of the trainer in the classic card', () => {
    const { element } = render(ClassicCardComponent, {
      ...VETERAN,
      reputation: { level: 4, points: 20, next: 80 },
    });

    expect(element.querySelector('h2')!.textContent!.trim()).toBe('Trainer card');
    expect(
      [...element.querySelectorAll('.pg-kv')].map((row) =>
        [...row.children].map((part) => part.textContent!.trim()).join(' '),
      ),
    ).toEqual([
      'ID No. 000042',
      'Money ₽12,450',
      'Pokédex 6 / 151',
      'Play time —',
      'Adventure started 12/01/2026',
      'Hall of Fame 01/02/2027 · ×2',
    ]);
  });

  describe.each(DESIGNS)('%s', (layout, design) => {
    it('draws the reputation of an account and leaves it out for a visitor', () => {
      const account = render(design, {
        ...VETERAN,
        reputation: { level: 4, points: 20, next: 80 },
      });
      expect(account.element.querySelector('app-reputation-bar [data-level]')!.textContent).toBe(
        '4',
      );
      expect(snapshotHtml(account.element)).toMatchSnapshot();

      TestBed.resetTestingModule();
      expect(render(design, NEWCOMER).element.querySelector('[data-reputation]')).toBeNull();
    });

    it('draws a trainer with money, Pokémon and an artist to credit', () => {
      const { element } = render(design, VETERAN);

      expect(element.querySelector(`[data-layout="${layout}"]`)).not.toBeNull();
      expect(element.textContent).toContain('000042');
      expect(element.textContent).toContain('₽12,450');
      expect(element.textContent).toContain('Sprite by hyo-oppa');
      expect(element.querySelectorAll('[data-testid="team"] img')).toHaveLength(6);
      expect(element.querySelector('[data-testid="team-empty"]')).toBeNull();
      const medals = [...element.querySelectorAll('li[aria-label^="Medal"]')].map((medal) => [
        medal.getAttribute('aria-label'),
        medal.classList.contains('won'),
      ]);
      expect(medals).toHaveLength(8);
      expect(medals.slice(2, 4)).toEqual([
        ['Medal 3', true],
        ['Medal 4, not earned yet', false],
      ]);
      expect(snapshotHtml(element)).toMatchSnapshot();
    });

    it('draws a new trainer, with the empty team and no date', () => {
      const { element } = render(design, NEWCOMER);

      expect(element.querySelector('[data-testid="team-empty"]')).not.toBeNull();
      expect(element.querySelectorAll('[data-testid="team"] img')).toHaveLength(0);
      expect(element.textContent).toContain('₽0');
      expect(element.textContent).not.toContain('Sprite by');
      expect(snapshotHtml(element)).toMatchSnapshot();
    });

    it('opens the picker from the character, which has a ✎ badge', () => {
      const { element, changeCharacter } = render(design, VETERAN);
      const character = element.querySelector<HTMLButtonElement>(
        '[data-testid="change-character"]',
      )!;

      expect(character.querySelector('img')!.alt).toBe('Brendan');
      expect(character.textContent).toContain('✎');
      expect(character.getAttribute('aria-label')).toBe('Change character');
      character.click();

      expect(changeCharacter).toHaveBeenCalledTimes(1);
    });
  });

  it('writes the machine lines of the passport with the data of the trainer', () => {
    const { element } = render(PassportCardComponent, VETERAN);
    const lines = [...element.querySelectorAll('.machine span')].map((line) =>
      line.textContent!.trim(),
    );

    expect(lines).toEqual(['P<POKASH'.padEnd(30, '<'), '000042<1POK006<<3MED'.padEnd(30, '<')]);
  });

  it('fills the ring of the hologram and the bar of the pixel card with the Pokédex', () => {
    const hologram = render(HologramCardComponent, { ...VETERAN, caught: 151 });
    expect(
      hologram.element.querySelector<HTMLElement>('.ring')!.style.getPropertyValue('--done'),
    ).toBe('360deg');
    expect(hologram.element.textContent).toContain('100 % complete');

    TestBed.resetTestingModule();
    const pixel = render(PixelCardComponent, { ...VETERAN, total: 0 });
    expect(pixel.element.querySelector<HTMLElement>('.bar span')!.style.width).toBe('0%');
  });
});
