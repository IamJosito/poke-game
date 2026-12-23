import { LevelReward, RareChoice, RewardList } from '../models/reputation.model';

export function levelReward(level: number, changes: Partial<LevelReward> = {}): LevelReward {
  return {
    level,
    milestone: level % 10 === 0,
    state: 'locked',
    items: [{ id: 'poke-ball', quantity: 2 }],
    money: 0,
    shinyTokens: 0,
    pokemon: [],
    ...changes,
  };
}

export function lastReward(changes: Partial<LevelReward> = {}): LevelReward {
  return levelReward(100, {
    items: [],
    pokemon: [151, 150, 144, 145, 146].map((id) => ({ id, shiny: true, level: 100 })),
    ...changes,
  });
}

/** A level whose reward is claimed and whose rare item is still to be chosen */
export function rareReward(level: number, choice: Partial<RareChoice> = {}): LevelReward {
  return levelReward(level, {
    state: 'claimed',
    choice: {
      state: 'claimable',
      options: ['choice-band', 'choice-specs', 'life-orb'],
      money: null,
      ...choice,
    },
  });
}

/** A few levels of each kind, with the last one */
export function rewardList(changes: Partial<RewardList> = {}): RewardList {
  return {
    level: 8,
    pending: 2,
    boxesFull: false,
    rewards: [
      levelReward(6, { state: 'claimed' }),
      levelReward(7, { state: 'claimable', items: [], money: 2000 }),
      levelReward(8, {
        state: 'claimable',
        items: [
          { id: 'great-ball', quantity: 1 },
          { id: 'cheri-berry', quantity: 3 },
        ],
      }),
      levelReward(9),
      levelReward(10, {
        items: [
          { id: 'poke-ball', quantity: 4 },
          { id: 'iron', quantity: 2 },
        ],
        money: 500,
        shinyTokens: 1,
      }),
      lastReward(),
    ],
    ...changes,
  };
}
