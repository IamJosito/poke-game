import { TestBed } from '@angular/core/testing';
import { LanguageService } from '../../services/language.service';
import { snapshotHtml } from '../../testing/html';
import { apiPokemon } from '../../testing/pokemon-detail';
import { toSpriteSets } from '../../transformer/pokemon-detail.transformer';
import { SpriteViewerComponent } from './sprite-viewer';

describe('SpriteViewerComponent', () => {
  beforeEach(() => TestBed.inject(LanguageService).use('en'));

  afterEach(() => localStorage.clear());

  async function setup(
    femaleRatio: number | null = 0.5,
    sprites = toSpriteSets(apiPokemon().sprites),
  ) {
    const fixture = TestBed.createComponent(SpriteViewerComponent);
    fixture.componentRef.setInput('name', 'Pikachu');
    fixture.componentRef.setInput('sprites', sprites);
    fixture.componentRef.setInput('femaleRatio', femaleRatio);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const button = (label: string) =>
      [...element.querySelectorAll('button')].find((b) => b.textContent?.trim() === label)!;
    const click = async (...labels: string[]) => {
      for (const label of labels) {
        button(label).click();
        await fixture.whenStable();
      }
    };
    const image = () => element.querySelector('img')?.getAttribute('src');
    const note = () => element.querySelector('[role="status"]')?.textContent?.trim();
    return { element, button, click, image, note };
  }

  it('starts with the official artwork', async () => {
    const { element, button, image, note } = await setup();

    expect(image()).toBe('https://sprites.test/artwork.png');
    expect(button('✨ Shiny').disabled).toBe(true);
    expect(note()).toBe('This game has no shiny sprites.');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('changes generation, game, gender and color', async () => {
    const { element, click, image } = await setup();
    const seen: string[] = [];

    for (const labels of [
      ['Gen I'],
      ['Gen IV'],
      ['♀ Female'],
      ['✨ Shiny'],
      ['♂ Male'],
      ['Gen V', 'Black / White (animated)'],
      ['Gen I'],
      ['Gen IV'],
      ['Normal'],
    ]) {
      await click(...labels);
      seen.push(`${labels.join(' > ')}: ${image()}`);
    }

    expect(seen).toMatchSnapshot();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('says when the female looks like the male', async () => {
    const { click, image, note } = await setup();

    await click('Gen I', '♀ Female');

    expect(image()).toBe('https://sprites.test/red-transparent.png');
    expect(note()).toContain('the female looks like the male');
  });

  it.each([
    { ratio: 1, disabled: '♂ Male', pressed: '♀ Female' },
    { ratio: 0, disabled: '♀ Female', pressed: '♂ Male' },
  ])(
    'only offers the gender of a species with ratio $ratio',
    async ({ ratio, disabled, pressed }) => {
      const { button, note } = await setup(ratio);

      expect(button(disabled).disabled).toBe(true);
      expect(button(pressed).getAttribute('aria-pressed')).toBe('true');
      expect(note()).not.toContain('looks like the male');
    },
  );

  it('offers no gender for a genderless species', async () => {
    const { element, button } = await setup(null);

    expect(element.textContent).toContain('Genderless');
    expect(button('♀ Female')).toBeUndefined();
  });

  it('copes with a pokemon without sprites', async () => {
    const { element, image } = await setup(0.5, []);

    expect(image()).toBeUndefined();
    expect(element.textContent).toContain('No sprites available');
  });
});
