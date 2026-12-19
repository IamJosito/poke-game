import { StatValues } from './capture.model';
import { Reputation } from './reputation.model';
import { Wallet } from './wallet.model';

export type BattleMode = 'story' | 'arcade';
export type SideId = 'PLAYER' | 'RIVAL';
export type BattlePhase = 'CHOOSING' | 'REPLACING' | 'ENDED';
export type BattleOutcome = 'WON' | 'LOST' | 'FLED';
export type StatusId =
  'BURN' | 'PARALYSIS' | 'SLEEP' | 'POISON' | 'BAD_POISON' | 'FREEZE' | 'CONFUSION';
export type BattleStat =
  'ATTACK' | 'DEFENSE' | 'SPECIAL_ATTACK' | 'SPECIAL_DEFENSE' | 'SPEED' | 'ACCURACY' | 'EVASION';
export type TrainerCategory =
  | 'YOUNGSTER'
  | 'BUG_CATCHER'
  | 'HIKER'
  | 'VETERAN'
  | 'RIVAL'
  | 'GYM_LEADER'
  | 'ELITE_FOUR'
  | 'CHAMPION';

/** `disabled` when it cannot be picked: no PP, or Teleport with nobody to change to */
export type BattleMoveSlot = { id: string; pp: number; maxPp: number; disabled: boolean };

export type BattleMember = {
  pokemonId: number;
  shiny: boolean;
  nickname?: string | null;
  gender?: 'male' | 'female' | null;
  level: number;
  experience: number;
  experienceToNext: number;
  hp: number;
  maxHp: number;
  status?: StatusId | null;
  confused: boolean;
  /** It cannot be changed, though Teleport still works */
  trapped: boolean;
  /** Who it has turned into with Transform; only the sprite changes */
  transformedInto?: { pokemonId: number; shiny: boolean } | null;
  /** Empty in the rival. The copied ones while transformed */
  moves: BattleMoveSlot[];
};

export type BattleTeam = { active: number; members: BattleMember[] };

export type Battle = {
  id: number | string;
  mode: BattleMode;
  version: number;
  turn: number;
  phase: BattlePhase;
  outcome?: BattleOutcome | null;
  canFlee: boolean;
  trainer?: TrainerCategory | null;
  streak: number;
  /** Arcade battles won in a row in the series; 0 in the story */
  runWins: number;
  player: BattleTeam;
  rival: BattleTeam;
};

export type BattleAction =
  { type: 'move'; move: string } | { type: 'switch'; index: number } | { type: 'flee' };

export type MessageKey =
  | 'ASLEEP'
  | 'FROZEN'
  | 'PARALYZED'
  | 'FLINCHED'
  | 'HURT_ITSELF'
  | 'NO_PP'
  | 'NO_EFFECT'
  | 'FAILED'
  | 'FLED'
  | 'RECHARGING'
  | 'CHARGING_SOLAR_BEAM'
  | 'CHARGING_SKY_ATTACK'
  | 'DUG_UNDERGROUND'
  | 'DIVED'
  | 'SURFACED'
  | 'CHARGED'
  | 'TRAPPED'
  | 'TRAP_ENDED'
  | 'FREED_BY_SPIN'
  | 'LOST_FOCUS'
  | 'STATS_CLEARED'
  | 'DRAGGED_OUT'
  | 'FUTURE_SIGHT_USED'
  | 'FUTURE_SIGHT_HIT'
  | 'GROUNDED'
  | 'COINS';

export type DamageSource =
  'MOVE' | 'CONFUSION' | 'BURN' | 'POISON' | 'RECOIL' | 'SELF_DESTRUCT' | 'CRASH' | 'TRAP';

/** What happened in a turn, in the order the screen has to play it */
export type BattleEvent =
  | { type: 'message'; key: MessageKey; side: SideId }
  | { type: 'move'; side: SideId; move: string }
  | { type: 'damage'; side: SideId; amount: number; hp: number; source: DamageSource }
  | { type: 'heal'; side: SideId; amount: number; hp: number }
  | { type: 'miss'; side: SideId }
  | { type: 'critical'; side: SideId }
  | { type: 'effectiveness'; side: SideId; multiplier: number }
  | { type: 'statusApplied'; side: SideId; status: StatusId }
  | { type: 'statusActive'; side: SideId; status: StatusId }
  | { type: 'statusCured'; side: SideId; status: StatusId }
  | { type: 'statChange'; side: SideId; stat: BattleStat; change: number; stage: number }
  | { type: 'fainted'; side: SideId; cause?: 'self-destruct' | 'explosion' | null }
  | { type: 'transform'; side: SideId; pokemonId: number; shiny: boolean }
  | { type: 'switch'; side: SideId; from: number; to: number }
  | { type: 'experience'; index: number; amount: number; level: number; experience: number }
  | { type: 'levelUp'; index: number; level: number; before: StatValues; after: StatValues }
  | {
      type: 'evolution';
      index: number;
      from: number;
      to: number;
      before: StatValues;
      after: StatValues;
    }
  | { type: 'rewards'; reputation: number; money: number }
  | { type: 'end'; outcome: BattleOutcome };

/** The answer of a turn; the wallet and the reputation only come when the battle ends */
export type TurnResponse = {
  events: BattleEvent[];
  battle: Battle;
  wallet?: Wallet;
  reputation?: Reputation;
};
