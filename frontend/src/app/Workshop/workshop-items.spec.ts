import { TestBed } from '@angular/core/testing';
import { BALLS } from '../Minigames/CircleCatch/balls/ball-catalog';
import { LanguageService } from '../services/language.service';
import {
  ballName,
  ballOfRecipe,
  MATERIALS,
  RECIPES,
  recipeItemId,
  workshopItemImage,
  workshopItemName,
} from './workshop-items';

describe('workshop items', () => {
  afterEach(() => localStorage.clear());

  it('has 16 materials and 35 recipes of balls that exist', () => {
    expect(MATERIALS).toHaveLength(16);
    expect(RECIPES).toHaveLength(35);
    expect(RECIPES.filter(({ ball }) => !BALLS.some(({ name }) => name === ball))).toEqual([]);
  });

  it('tells a recipe item from the rest', () => {
    expect(ballOfRecipe(recipeItemId('great-ball'))).toBe('great-ball');
    expect(ballOfRecipe('recipe-cherish-ball')).toBeNull();
    expect(ballOfRecipe('copper')).toBeNull();
  });

  it('takes apricorns from PokeAPI, and everything else from the app', () => {
    expect(workshopItemImage('red-apricorn')).toContain('PokeAPI/sprites');
    expect(workshopItemImage('copper')).toBe('/assets/items/copper.png');
    expect(workshopItemImage('recipe-master-ball')).toBe('/assets/items/recipe.png');
  });

  it('names every material and recipe, with the Ancient ones at the end in Spanish', async () => {
    const language = TestBed.inject(LanguageService);
    const names = () =>
      [...MATERIALS, ...RECIPES.map(({ ball }) => recipeItemId(ball))].map((id) =>
        workshopItemName(id, language),
      );

    expect(names()).toMatchSnapshot();
    expect(workshopItemName('poke-ball', language)).toBeNull();
    expect(ballName('lajet-ball', language)).toBe('Ancient Jet Ball');

    language.use('es');
    await language.ready();
    expect(names()).toMatchSnapshot();
    expect(ballName('lajet-ball', language)).toBe('Aero Ball Ancestral');
  });
});
