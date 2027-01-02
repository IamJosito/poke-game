import { HttpTestingController } from '@angular/common/http/testing';
import { Daycare, DaycarePair, DaycareStage } from '../models/daycare.model';
import { DAYCARE_URL } from '../services/daycare.service';
import { settle } from './inventory';

/** A Charizard and a Gyarados at the first place, at that stage */
export function pairOf(
  stage: DaycareStage = 'incubating',
  changes: Partial<DaycarePair> = {},
): DaycarePair {
  const [wins, needed] = { breeding: [1, 3], incubating: [1, 4], ready: [4, 4] }[stage];
  return {
    id: 10,
    slot: 1,
    parents: [
      { copyId: 1, pokemonId: 6, shiny: false, gender: 'female', nickname: null },
      { copyId: 2, pokemonId: 130, shiny: false, gender: 'male', nickname: null },
    ],
    stage,
    wins,
    needed,
    ...changes,
  };
}

export function daycareOf(changes: Partial<Daycare> = {}): Daycare {
  return { slots: 1, maxSlots: 3, pairs: [], ...changes };
}

/** Answers the request for the daycare of the account */
export async function flushDaycare(
  http: HttpTestingController,
  changes: Partial<Daycare> = {},
): Promise<void> {
  await settle();
  http.expectOne(DAYCARE_URL).flush(daycareOf(changes));
  await settle();
}
