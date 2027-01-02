import type { TranslationKey } from '../i18n/translations';
import { BALLS } from '../Minigames/CircleCatch/balls/ball-catalog';
import type { GlobalItemId } from '../models/global-item.model';
import type { LanguageService } from '../services/language.service';
import catalog from './workshop-catalog.json';

/** How one ball is crafted: the nine slots of the table by rows and the balls each craft gives */
export type Recipe = {
  ball: string;
  yield: number;
  grid: readonly (string | null)[];
};

/** What goes on the crafting table, in the order the screens list it */
export const MATERIALS: readonly string[] = catalog.materials;

export const RECIPES: readonly Recipe[] = catalog.recipes;

/** What is crafted besides balls: everybody has these recipes, and there is only one of each item */
export type ItemRecipe = {
  item: GlobalItemId;
  yield: number;
  grid: readonly (string | null)[];
};

export const ITEM_RECIPES = catalog.itemRecipes as readonly ItemRecipe[];

const RECIPE_PREFIX = 'recipe-';
const SPRITES_URL = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items';
const ITEMS_PATH = '/assets/items';

/** The item that unlocks the recipe of a ball */
export function recipeItemId(ball: string): string {
  return `${RECIPE_PREFIX}${ball}`;
}

/** The ball a recipe item unlocks, or `null` for anything else */
export function ballOfRecipe(id: string): string | null {
  const ball = id.startsWith(RECIPE_PREFIX) ? id.slice(RECIPE_PREFIX.length) : null;
  return RECIPES.some((recipe) => recipe.ball === ball) ? ball : null;
}

export function isMaterial(id: string): boolean {
  return MATERIALS.includes(id);
}

/** Apricorns are the only materials of PokeAPI, which also has their descriptions */
export function isApricorn(id: string): boolean {
  return isMaterial(id) && id.endsWith('-apricorn');
}

/** Picture of a material or a recipe item; every recipe shares the scroll */
export function workshopItemImage(id: string): string {
  if (isApricorn(id)) {
    return `${SPRITES_URL}/${id}.png`;
  }
  return `${ITEMS_PATH}/${ballOfRecipe(id) ? 'recipe' : id}.png`;
}

/** Name of a ball in the language of the app, or its id when it is not one */
export function ballName(id: string, language: LanguageService): string {
  return BALLS.find(({ name }) => name === id)?.label[language.language()] ?? id;
}

/** Name of a material or a recipe item, or `null` for anything else */
export function workshopItemName(id: string, language: LanguageService): string | null {
  const ball = ballOfRecipe(id);
  if (ball) {
    return language.translate('workshop.recipeName', { ball: ballName(ball, language) });
  }
  return isMaterial(id) ? language.translate(`materials.${id}` as TranslationKey) : null;
}
