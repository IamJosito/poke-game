import {
  Battle,
  BattleEvent,
  BattleMember,
  BattleMoveSlot,
  TurnResponse,
} from '../models/battle.model';
import { StatValues } from '../models/capture.model';

export function moveOf(id: string, maxPp: number, pp = maxPp, disabled = pp <= 0): BattleMoveSlot {
  return { id, pp, maxPp, disabled };
}

export function memberOf(changes: Partial<BattleMember> = {}): BattleMember {
  return {
    pokemonId: 4,
    shiny: false,
    gender: 'male',
    level: 15,
    experience: 85,
    experienceToNext: 15,
    hp: 41,
    maxHp: 41,
    confused: false,
    trapped: false,
    types: ['fire'],
    moves: [
      moveOf('scratch', 35),
      moveOf('growl', 40),
      moveOf('ember', 25),
      moveOf('smokescreen', 20, 0),
    ],
    ...changes,
  };
}

export function battleOf(changes: Partial<Battle> = {}): Battle {
  return {
    id: 7,
    mode: 'story',
    version: 1,
    turn: 1,
    phase: 'CHOOSING',
    canFlee: false,
    difficulty: 'EASY',
    trainer: 'YOUNGSTER',
    streak: 2,
    runWins: 0,
    player: {
      active: 0,
      members: [
        memberOf(),
        memberOf({
          pokemonId: 25,
          types: ['electric'],
          gender: 'female',
          level: 14,
          hp: 38,
          maxHp: 38,
        }),
        memberOf({ pokemonId: 1, types: ['grass', 'poison'], level: 13, hp: 0, maxHp: 38 }),
      ],
    },
    rival: {
      active: 0,
      members: [
        memberOf({ pokemonId: 19, types: ['normal'], level: 12, hp: 32, maxHp: 32, moves: [] }),
        memberOf({
          pokemonId: 16,
          types: ['normal', 'flying'],
          level: 11,
          hp: 33,
          maxHp: 33,
          gender: 'female',
          moves: [],
        }),
      ],
    },
    ...changes,
  };
}

export function statsOf(base: number): StatValues {
  return {
    hp: base + 16,
    attack: base,
    defense: base,
    specialAttack: base + 2,
    specialDefense: base,
    speed: base + 4,
  };
}

export function turnOf(events: BattleEvent[], battle: Battle = battleOf()): TurnResponse {
  return { events, battle };
}
