import { HttpTestingController } from '@angular/common/http/testing';
import { Workshop } from '../models/workshop.model';
import { WORKSHOP_URL } from '../services/workshop.service';
import { settle } from './inventory';

export function workshopOf(changes: Partial<Workshop> = {}): Workshop {
  return { materials: [], recipeItems: [], unlockedRecipes: ['poke-ball'], ...changes };
}

/** What a Poké Ball takes: four red apricorns and one copper */
export const POKE_BALL_MATERIALS: Workshop['materials'] = [
  { itemId: 'red-apricorn', quantity: 12 },
  { itemId: 'copper', quantity: 3 },
];

/** The slot of each material in the recipe of the Poké Ball */
export const POKE_BALL_SLOTS: [number, string][] = [
  [1, 'red-apricorn'],
  [3, 'red-apricorn'],
  [4, 'copper'],
  [5, 'red-apricorn'],
  [7, 'red-apricorn'],
];

/** Answers the request for the Workshop of the account */
export async function flushWorkshop(
  http: HttpTestingController,
  changes: Partial<Workshop> = {},
): Promise<void> {
  await settle();
  http.expectOne(WORKSHOP_URL).flush(workshopOf(changes));
  await settle();
}
