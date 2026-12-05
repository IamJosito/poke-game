import { REFLEX_IMAGES, reflexScene } from './reflex-scene';

describe('reflex scenes', () => {
  it('hides each Pokémon where its first type lives', () => {
    const scenes = (['grass', 'rock', 'fire', 'water', 'ice'] as const).map((type) =>
      reflexScene([type, 'flying']),
    );

    expect(scenes).toMatchSnapshot();
    expect(reflexScene([]).habitat).toBe('meadow');
  });

  it('lists a drawing for every scene, to download them ahead of time', () => {
    expect(REFLEX_IMAGES).toMatchSnapshot();
  });
});
