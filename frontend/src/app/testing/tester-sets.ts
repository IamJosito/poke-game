import { TesterSet } from '../models/admin.model';

/** A set of a TESTER, halfway through a day */
export function testerSet(changes: Partial<TesterSet> = {}): TesterSet {
  return {
    id: 4,
    name: 'Balls',
    icon: 'sprites:sprites/items/poke-ball.png',
    iconUrl: '/api/set-icons/1',
    resources: [
      { itemId: 'poke-ball', quantity: 30 },
      { currency: 'pokedollars', quantity: 500 },
    ],
    limit: { uses: 3, reset: 'DAILY' },
    usesLeft: 3,
    periodStartedAt: '2026-12-13T00:00:00Z',
    resetsAt: '2026-12-14T00:00:00Z',
    expiresAt: null,
    ...changes,
  };
}
