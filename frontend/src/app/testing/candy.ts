import { HttpTestingController } from '@angular/common/http/testing';
import { Candies } from '../models/candy.model';
import { CANDIES_URL } from '../services/candy.service';
import { settle } from './inventory';

export function candiesOf(changes: Partial<Candies> = {}): Candies {
  return { quantity: 0, battling: [], evolutions: [], ...changes };
}

/** Answers the requests for the Rare Candies there are, if any */
export async function flushCandies(
  http: HttpTestingController,
  candies: Candies = candiesOf(),
): Promise<void> {
  await settle();
  http.match(CANDIES_URL).forEach((request) => request.flush(candies));
  await settle();
}
