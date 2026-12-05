import { snapshotHtml } from '../../testing/html';
import { TestBed } from '@angular/core/testing';
import { Pokemon } from '../../models/pokemon.model';
import { PokemonCardComponent } from './pokemon-card';

const BULBASAUR: Pokemon = {
  id: 1,
  name: 'bulbasaur',
  displayName: 'Bulbasaur',
  artworkUrl: 'https://example.test/artwork/1.png',
  spriteUrl: 'https://example.test/sprite/1.png',
};

describe('PokemonCardComponent', () => {
  async function setup(discovered?: boolean) {
    const fixture = TestBed.createComponent(PokemonCardComponent);
    fixture.componentRef.setInput('pokemon', BULBASAUR);
    if (discovered !== undefined) {
      fixture.componentRef.setInput('discovered', discovered);
    }
    await fixture.whenStable();

    return fixture.nativeElement as HTMLElement;
  }

  it('hides an undiscovered pokemon behind a silhouette', async () => {
    const element = await setup();
    const image = element.querySelector('img')!;

    expect(image.classList).toContain('brightness-0');
    expect(image.alt).toBe('Unknown Pokémon');
    expect(element.querySelector('h2')?.textContent?.trim()).toBe('???');
    expect(element.textContent).not.toContain('Bulbasaur');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('reveals a discovered pokemon', async () => {
    const element = await setup(true);
    const image = element.querySelector('img')!;

    expect(image.classList).not.toContain('brightness-0');
    expect(image.alt).toBe('Bulbasaur');
    expect(element.querySelector('h2')?.textContent?.trim()).toBe('Bulbasaur');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });
});
