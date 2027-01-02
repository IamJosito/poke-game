import { CampGrowth } from './camp.model';
import type { ThrowQuality } from '../Minigames/CircleCatch/capture-rules';
import type { ZoneDifficulty, ZoneId } from './battle-zone.model';
import { CaughtItem, PokemonCopy, StatValues } from './capture.model';
import { GymDifficulty, GymWin, LeagueBattle, LeagueEnd } from './gym.model';
import { PokemonType } from './pokemon-detail.model';
import { Reputation, ReputationBoost } from './reputation.model';
import type { TournamentBattle, TournamentEnd } from './tournament.model';
import { Earnings, Wallet } from './wallet.model';

export type WeatherId =
  'rain' | 'sun' | 'sandstorm' | 'snow' | 'hail' | 'heavyRain' | 'extremeSun' | 'strongWinds';
export type TerrainId = 'electric' | 'grassy' | 'misty' | 'psychic';
/** A weather or terrain in play; the extreme weathers count no turns */
export type FieldState<T extends string> = { id: T; turns?: number };
export type FieldPhase = 'start' | 'turn' | 'end';
/** What guards a side, whoever is out */
export type BarrierId =
  'reflect' | 'light-screen' | 'safeguard' | 'mist' | 'tailwind' | 'aurora-veil' | 'lucky-chant';
/** The turns left of each barrier of a side, or 0 while they are not known */
export type Barriers = Partial<Record<BarrierId, number>>;
/** `hold` when it has just softened a hit or kept something off */
export type BarrierPhase = 'start' | 'hold' | 'end' | 'broken';
/** What waits on a side for those that come out */
export type HazardId = 'spikes' | 'toxic-spikes' | 'stealth-rock' | 'sticky-web';
/** `blown` when a Defog takes it away, and `stepped` when somebody has just fallen in it */
export type HazardPhase = 'start' | 'absorbed' | 'end' | 'blown' | 'stepped';
/** The layers of each hazard of a side, in the order they were set */
export type Hazards = Partial<Record<HazardId, number>>;
/** What changes the rules for both sides */
export type RoomId =
  | 'gravity'
  | 'wonder-room'
  | 'magic-room'
  | 'trick-room'
  | 'mud-sport'
  | 'water-sport'
  | 'fairy-lock';

/** The captures in a row of one species, and the percentage they add to the chance of a shiny one */
export type ShinyChain = { pokemonId: number; length: number; percent: number; full: boolean };

export type BattleMode = 'story' | 'arcade' | 'wild' | 'gym' | 'league' | 'tournament' | 'weekly';
/** The one against a friend is played apart, over the live connection */
export type PlayedMode = BattleMode | 'friend';
export type SideId = 'PLAYER' | 'RIVAL';
export type BattlePhase = 'CHOOSING' | 'REPLACING' | 'ENDED';
export type BattleOutcome = 'WON' | 'LOST' | 'FLED' | 'CAUGHT';
export type StatusId =
  'BURN' | 'PARALYSIS' | 'SLEEP' | 'POISON' | 'BAD_POISON' | 'FREEZE' | 'CONFUSION';
export type BattleStat =
  'ATTACK' | 'DEFENSE' | 'SPECIAL_ATTACK' | 'SPECIAL_DEFENSE' | 'SPEED' | 'ACCURACY' | 'EVASION';
export type TrainerCategory =
  | 'YOUNGSTER'
  | 'BUG_CATCHER'
  | 'BLACK_BELT'
  | 'EXPERT'
  | 'HIKER'
  | 'POLICEMAN'
  | 'ROUGHNECK'
  | 'BURGLAR'
  | 'VETERAN'
  | 'RISING_STAR'
  | 'RIVAL'
  | 'GYM_LEADER'
  | 'ELITE_FOUR'
  | 'CHAMPION';

/** Why a move with PP cannot be picked: Encore, Disable, Taunt, Imprison, a choice item, Assault Vest… */
export type BlockReason =
  | 'ENCORED'
  | 'DISABLED'
  | 'TAUNTED'
  | 'SEALED'
  | 'CHOICE'
  | 'VEST'
  | 'BERRY'
  /** It cannot be used twice in a row */
  | 'RECENT'
  /** Its throat is hurt, or it cannot recover HP */
  | 'SILENCED'
  | 'HEALING'
  /** It is the one it has just used */
  | 'TORMENTED';

/** What a move has left on a Pokémon; `turns` are those left, when they are known */
export type LastingId =
  | 'SALT_CURE'
  | 'SYRUP_BOMB'
  | 'THROAT_CHOP'
  | 'HEAL_BLOCK'
  | 'GLAIVE_RUSH'
  | 'ATTRACT'
  | 'TORMENT'
  | 'NIGHTMARE'
  | 'OCTOLOCK'
  | 'HELD'
  | 'NO_RETREAT'
  | 'FORESIGHT'
  | 'MIRACLE_EYE'
  | 'TAR_SHOT'
  | 'TELEKINESIS'
  | 'LOCK_ON'
  | 'GRUDGE'
  | 'ELECTRIFY'
  | 'POWDER'
  | 'POWER_TRICK'
  | 'AUTOTOMIZE';
export type Lasting = { id: LastingId; turns?: number };

/**
 * What may happen to an item besides going off. Up to `REVEALED` it is told of who holds it, and
 * from `EATEN` on of who has it from then on, which eats it at once with `EATEN`
 */
export type ItemFate =
  | 'REMOVED'
  | 'BURNED'
  | 'CORRODED'
  | 'THROWN'
  | 'OFFERED'
  | 'REVEALED'
  | 'EATEN'
  | 'STOLEN'
  | 'SWAPPED'
  | 'GIVEN'
  | 'RECYCLED'
  | 'HARVESTED'
  | 'PICKED_UP';
/** `turns` are those left, when they are known, and `move` the only one that is allowed */
export type MoveBlock = { reason: BlockReason; turns?: number; move?: string };

/** `disabled` when it cannot be picked: blocked, no PP, or Teleport with nobody to change to */
export type BattleMoveSlot = {
  id: string;
  pp: number;
  maxPp: number;
  disabled: boolean;
  block?: MoveBlock;
};

/** Who a Pokémon of the player looks like with its Illusion, which the rival does not know is not that one */
export type Disguise = {
  pokemonId: number;
  shiny: boolean;
  nickname?: string | null;
  gender?: 'male' | 'female' | null;
  sprite?: string;
};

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
  transformedInto?: { pokemonId: number; shiny: boolean; sprite?: string } | null;
  /** The sprite of the form it is in, when it is not its own */
  sprite?: string;
  /** Only in the active one of the player */
  disguise?: Disguise;
  /**
   * Only in one of the player that fights at a lower `level` than its own, in hard: the one it really has. Its
   * experience is of that level, and so are the events `experience`, `levelUp` and `evolution`
   */
  realLevel?: number;
  /** Only those that are not 0, from -6 to 6 */
  stages?: Partial<Record<BattleStat, number>>;
  /** What it holds now; that of the rival is only told once it has been seen */
  heldItem?: string | null;
  /** The last item it has spent in this battle */
  spentItem?: string | null;
  /** Those it has now, which a move may have changed */
  types: PokemonType[];
  /** What the moves have left on it, if anything */
  lasting?: Lasting[];
  /** Behind a Substitute */
  substitute?: boolean;
  /** Out of sight with this move, until it strikes */
  hiding?: string | null;
  /** Taken up in the air by the Sky Drop of the other one */
  aloft?: boolean;
  /** The ability it has now, when it is not its own */
  ability?: string;
  /** The stats a move has swapped or shared, without the numbers in the rival */
  altered?: { stat: BattleStat; from?: number; to?: number }[];
  /** Empty in the rival. The copied ones while transformed */
  moves: BattleMoveSlot[];
};

export type BattleTeam = {
  active: number;
  members: BattleMember[];
  hazards?: Hazards;
  barriers?: Barriers;
  /** Whoever comes out next gets what Baton Pass leaves */
  passing?: boolean;
  /** It is choosing which of the fainted ones a Revival Blessing brings back */
  reviving?: boolean;
  /** The move that makes the one fighting leave, while who takes its place is chosen */
  leavingWith?: string | null;
};

export type Battle = {
  id: number | string;
  mode: PlayedMode;
  version: number;
  turn: number;
  phase: BattlePhase;
  outcome?: BattleOutcome | null;
  canFlee: boolean;
  /** How hard the rival plays; not told in a battle against a friend */
  difficulty?: ZoneDifficulty | 'BOSS';
  trainer?: TrainerCategory | null;
  /** The friend fought, only in a battle against one */
  friend?: string;
  /** False when the other one is who has to choose now; the server always waits otherwise */
  choosing?: boolean;
  /** Who gave up a battle between friends */
  forfeit?: SideId | null;
  streak: number;
  /** Arcade battles won in a row in the series; 0 in the story */
  runWins: number;
  /** The shiny chain; only against a wild one, with the «shiny chain» upgrade */
  chain?: ShinyChain;
  /** Whether «gentle hit» is on; only against a wild one, with the upgrade */
  gentleHit?: boolean;
  /** Where it is fought; null, or not there, out of the zones */
  zone?: ZoneId | null;
  /** The levels of the Pokémon of the zone */
  zoneLevels?: { min: number; max: number };
  /** The percentage of extra money `streak` gives in the zones; once it is won, in the next battle */
  streakBonus?: number;
  /** The gym leader it is fought against and the medal they give; only in `gym` */
  leader?: string;
  medal?: number;
  /** Which battle of the league it is; only in `league` */
  league?: LeagueBattle;
  /** Only in `gym` and `league` */
  gymDifficulty?: GymDifficulty;
  /** Which battle of the tournament it is; only in `tournament` */
  tournament?: TournamentBattle;
  player: BattleTeam;
  rival: BattleTeam;
  weather?: FieldState<WeatherId> | null;
  terrain?: FieldState<TerrainId> | null;
  /** The turns left of what is over the whole field */
  rooms?: Partial<Record<RoomId, number>>;
  /** Only when it is created: what the abilities did on the way in, already counted above */
  events?: BattleEvent[];
};

export type BattleAction =
  | { type: 'move'; move: string }
  | { type: 'switch'; index: number }
  | { type: 'flee' }
  | { type: 'ball'; ball: string; throw: ThrowName };

/** How a ball was thrown at a wild Pokémon */
export type ThrowName = 'missed' | ThrowQuality['name'];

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
  | 'COINS'
  | 'STAT_NOT_LOWERED'
  | 'ENDURED'
  | 'ANTICIPATES'
  | 'FOREWARNED'
  | 'TRACED'
  | 'MOLD_BREAKER'
  | 'PRESSURE'
  | 'NEUTRALIZING_GAS'
  | 'GAS_ENDED'
  | 'DISABLED'
  | 'DISABLE_ENDED'
  | 'INFATUATED'
  | 'IN_LOVE'
  | 'IMMOBILIZED_BY_LOVE'
  | 'ALL_STATS_CLEARED'
  | 'GRAVITY_STOPS'
  | 'SHIELD_UP'
  | 'SHIELDED'
  | 'BRACED'
  | 'QUICK_GUARD_UP'
  | 'QUICK_GUARD_HELD'
  | 'WIDE_GUARD_UP'
  | 'WIDE_GUARD_HELD'
  | 'FELL_FOR_FEINT'
  | 'DRIVEN_AWAY'
  | 'SEEDED'
  | 'SEED_GONE'
  | 'CURSED'
  | 'DROWSY'
  | 'TAUNTED'
  | 'TAUNT_ENDED'
  | 'ENCORED'
  | 'ENCORE_ENDED'
  | 'ABILITY_GONE'
  | 'WORRIED'
  | 'SOAKED'
  | 'CANNOT_LEAVE'
  | 'SPITED'
  | 'SEALING'
  | 'BOND_READY'
  | 'BOND_TAKES'
  | 'PERISH_SONG'
  | 'PERISH_COUNT'
  | 'DISABLED_STOPS'
  | 'TAUNT_STOPS'
  | 'SEAL_STOPS'
  | 'NO_PP_LEFT'
  | 'OHKO'
  | 'AQUA_RING'
  | 'INGRAINED'
  | 'ROOTED'
  | 'ANCHORED'
  | 'MAGNET_RISE'
  | 'MAGNET_RISE_ENDED'
  | 'PUMPED'
  | 'CONCENTRATING'
  | 'LOCKED_ON'
  | 'AROMATHERAPY'
  | 'STOCKPILE_ENDED'
  | 'WISH_GRANTED'
  | 'BELLY_DRUM'
  | 'STATS_COPIED'
  | 'GUARD_SWAPPED'
  | 'POWER_SWAPPED'
  | 'TYPE_COPIED'
  | 'TYPE_CHANGED'
  | 'ABILITY_COPIED'
  | 'MIMICKED'
  | 'PP_RESTORED'
  | 'AIMING'
  | 'RUSHES'
  | 'BARB_STUCK'
  | 'ITEM_KEPT'
  | 'EMBARGOED'
  | 'EMBARGO_ENDED'
  | 'TEATIME'
  | 'UNNERVES'
  | 'MAGNITUDE'
  | 'ALL_OUT'
  | 'RAGING'
  | 'BURNT_OUT'
  | 'ELECTRICITY_SPENT'
  | 'BIDING'
  | 'HEATING_BEAK'
  | 'SETTING_TRAP'
  | 'TRAP_UNSPRUNG'
  | 'DOOM_DESIRE_USED'
  | 'DOOM_DESIRE_HIT'
  | 'GUARD_BROKEN'
  | 'STATS_STOLEN'
  | 'NEITHER_LEAVES'
  | 'ION_DELUGE'
  | 'SALTED'
  | 'SYRUPED'
  | 'SYRUP_SLOWS'
  | 'SILENCED'
  | 'HEAL_BLOCKED'
  | 'HEAL_BLOCK_ENDED'
  | 'SILENCE_STOPS'
  | 'HEAL_BLOCK_STOPS'
  | 'SPRANG_UP'
  | 'FLEW_UP'
  | 'VANISHED_PHANTOM'
  | 'VANISHED_SHADOW'
  | 'CHARGING_ELECTRO_SHOT'
  | 'CHARGING_FREEZE_SHOCK'
  | 'CHARGING_GEOMANCY'
  | 'CHARGING_ICE_BURN'
  | 'CHARGING_METEOR_BEAM'
  | 'CHARGING_RAZOR_WIND'
  | 'CHARGING_SOLAR_BLADE'
  | 'TUCKED_HEAD'
  | 'TAKEN_UP'
  | 'TOO_HEAVY'
  | 'HELD_ALOFT'
  | 'LET_GO'
  | 'CAME_DOWN'
  | 'REAPPEARED'
  | 'CRAFTY_SHIELD_UP'
  | 'CRAFTY_SHIELD_HELD'
  | 'MAT_BLOCK_UP'
  | 'MAT_BLOCK_HELD'
  | 'COAT_UP'
  | 'GIVEN_BACK'
  | 'LYING_IN_WAIT'
  | 'SNATCHED'
  | 'JOKE'
  | 'WISH_FULFILLED'
  | 'MOON_GRANTED'
  | 'WEIGHT_LOST'
  | 'STATS_SWAPPED'
  | 'GUARD_SPLIT'
  | 'POWER_SPLIT'
  | 'SPEED_SWAPPED'
  | 'PAIN_SPLIT'
  | 'ATTACK_AND_DEFENSE_SWAPPED'
  | 'NO_RETREAT'
  | 'TIDIED_UP'
  | 'STATS_INVERTED'
  | 'HEAL_BELL'
  | 'TYPE_ADDED'
  | 'ABILITY_CHANGED'
  | 'ABILITIES_SWAPPED'
  | 'ELECTRIFIED'
  | 'IDENTIFIED'
  | 'EYED'
  | 'GRUDGE_READY'
  | 'GRUDGED'
  | 'NIGHTMARE_STARTED'
  | 'OCTOLOCKED'
  | 'OCTOLOCK_SQUEEZES'
  | 'POWDERED'
  | 'POWDER_EXPLODED'
  | 'TARRED'
  | 'LIFTED'
  | 'LIFT_ENDED'
  | 'TORMENTED'
  | 'COURTS_CHANGED'
  | 'HAPPY_HOUR'
  | 'CELEBRATED'
  | 'INSTRUCTED'
  | 'BURSTING_AURA'
  | 'BLAZING_AURA'
  | 'LOAFING'
  | 'SLOW_START'
  | 'SLOW_START_ENDED';

export type DamageSource =
  | 'MOVE'
  | 'CONFUSION'
  | 'BURN'
  | 'POISON'
  | 'RECOIL'
  | 'SELF_DESTRUCT'
  | 'CRASH'
  | 'TRAP'
  | 'ABILITY'
  | 'SANDSTORM'
  | 'HAIL'
  | 'SPIKES'
  | 'STEALTH_ROCK'
  | 'LEECH_SEED'
  | 'CURSE'
  | 'SALT_CURE'
  | 'SACRIFICE'
  | 'DESTINY_BOND'
  | 'PERISH_SONG'
  | 'ITEM'
  /** What it holds itself, which tells of it before */
  | 'OWN_ITEM'
  | 'SPIKY_SHIELD'
  | 'NIGHTMARE'
  | 'PAIN_SPLIT'
  | 'POWDER';

/** What happened in a turn, in the order the screen has to play it */
export type BattleEvent =
  | {
      type: 'message';
      key: MessageKey;
      side: SideId;
      move?: string;
      ability?: string;
      /** The PP lost or the turns left */
      amount?: number;
      pokemonType?: PokemonType;
    }
  | { type: 'ability'; side: SideId; pokemonId: number; ability: string }
  /** The item it holds goes off, and is gone when it is `spent`; what it does comes after */
  | { type: 'item'; side: SideId; pokemonId: number; item: string; spent: boolean }
  /** Something else happens to an item; `emptied` is who has none from then on because of it */
  | {
      type: 'itemMoved';
      side: SideId;
      pokemonId: number;
      item: string;
      fate: ItemFate;
      emptied?: SideId;
    }
  | { type: 'boost'; side: SideId; moveType: PokemonType }
  /** `called` when another move, such as Metronome, has made it use this one, which costs no PP */
  | { type: 'move'; side: SideId; move: string; called?: boolean }
  | { type: 'damage'; side: SideId; amount: number; hp: number; source: DamageSource }
  | {
      type: 'heal';
      side: SideId;
      amount: number;
      hp: number;
      source?: 'GRASSY_TERRAIN' | 'LEECH_SEED' | 'AQUA_RING' | 'INGRAIN';
    }
  | { type: 'weather'; phase: FieldPhase; id: WeatherId; turns?: number }
  | { type: 'terrain'; phase: FieldPhase; id: TerrainId; turns?: number }
  | { type: 'barrier'; side: SideId; id: BarrierId; phase: BarrierPhase }
  | { type: 'hazard'; side: SideId; id: HazardId; phase: HazardPhase; layers?: number }
  | { type: 'room'; id: RoomId; phase: 'start' | 'end' }
  | { type: 'miss'; side: SideId }
  | { type: 'critical'; side: SideId }
  | { type: 'effectiveness'; side: SideId; multiplier: number }
  | { type: 'statusApplied'; side: SideId; status: StatusId; hazard?: HazardId; yawned?: boolean }
  | { type: 'statusActive'; side: SideId; status: StatusId }
  | { type: 'statusCured'; side: SideId; status: StatusId }
  /** All its stages are now these, copied or swapped */
  | { type: 'stages'; side: SideId; stages: Partial<Record<BattleStat, number>> }
  | { type: 'statChange'; side: SideId; stat: BattleStat; change: number; stage: number }
  | { type: 'fainted'; side: SideId; cause?: 'self-destruct' | 'explosion' | null }
  | { type: 'transform'; side: SideId; pokemonId: number; shiny: boolean; sprite?: string }
  /** It is in another form now, or in its own one without `sprite`; `ability` is what has done it, if it has no banner */
  | {
      type: 'form';
      side: SideId;
      form?: string;
      sprite?: string;
      types: PokemonType[];
      ability?: string;
    }
  /** Its Illusion is over: it really is the member at `index`, and this is how it is */
  | {
      type: 'unmasked';
      side: SideId;
      index: number;
      pokemonId: number;
      shiny: boolean;
      nickname?: string;
      gender?: 'male' | 'female';
      types: PokemonType[];
      hp: number;
      maxHp: number;
    }
  | {
      type: 'switch';
      side: SideId;
      from: number;
      to: number;
      /** What Baton Pass has left it */
      stages?: Partial<Record<BattleStat, number>>;
      confused?: boolean;
      /** It comes out behind the Substitute of the one it replaces */
      substitute?: boolean;
      /** How that of the rival is as it comes out */
      hp?: number;
      maxHp?: number;
      status?: StatusId;
      /** The one of the form it comes out in */
      sprite?: string;
      /** Only of the player */
      disguise?: Disguise;
    }
  /** Something happens to the Substitute in front of the Pokémon of a side */
  | { type: 'substitute'; side: SideId; phase: 'start' | 'hit' | 'broken' }
  /** The member at `index`, who had fainted, has `hp` again */
  | { type: 'revived'; side: SideId; index: number; hp: number }
  | { type: 'experience'; index: number; amount: number; level: number; experience: number }
  | { type: 'levelUp'; index: number; level: number; before: StatValues; after: StatValues }
  | {
      type: 'evolution';
      index: number;
      from: number;
      to: number;
      before: StatValues;
      after: StatValues;
      /** The species it left behind, already in the Boxes */
      shed?: number;
    }
  /** The ball thrown at the wild one shook that many times, and may have caught it */
  /** `returned` when it broke free and the ball is back, with the «return ball» upgrade */
  | { type: 'ball'; ball: string; shakes: number; caught: boolean; returned?: boolean }
  | { type: 'rewards'; reputation: number; money: number }
  | { type: 'end'; outcome: BattleOutcome };

/**
 * A berry the member of the team at `index` ate in a battle that is over: how many are `left` in the
 * bag, and whether it `holds` another one
 */
export type EatenBerry = {
  index: number;
  berry: string;
  left: number;
  holds: boolean;
  /** The same one is back, with the «eternal berries» upgrade */
  returned?: boolean;
};

/** What the member at `index` took from a wild Pokémon; `money` is what it paid, as it was a repeated one */
export type WonItem = { index: number; itemId: string; money?: number };

/** A rare item won at random; `money` is what it paid, as it was a repeated one */
export type WonRare = { itemId: string; money?: number };

/** The rare items of the story battles at very hard */
export type BattleRare = {
  /** The wins counted, from 1 to `of`, for the next one to choose */
  progress: { wins: number; of: number };
  /** Only with the win that gives it */
  won?: WonRare;
  /** The one pending to choose; without options it pays `money` instead */
  choice?: { options: string[]; money?: number };
};

/** The answer of choosing the pending one: the item given, or the money paid instead */
export type ChosenRare = {
  itemId: string | null;
  money: number | null;
  rare: BattleRare;
  wallet: Wallet;
};

/**
 * The answer of a turn; the wallet, the reputation, the berries, the items and the rare ones only come
 * when the battle ends
 */
export type TurnResponse = {
  events: BattleEvent[];
  battle: Battle;
  wallet?: Wallet;
  reputation?: Reputation;
  berries?: EatenBerry[];
  items?: WonItem[];
  /** Only when a story one is won at very hard */
  rare?: BattleRare;
  /** Only when the wild one is caught */
  caught?: BattleCatch;
  /** Only when a gym leader is beaten */
  gym?: GymWin;
  /** Only when a battle of the league ends, won or lost */
  league?: LeagueEnd;
  /** Only when a battle of the tournament ends, won or lost */
  tournament?: TournamentEnd;
  /** Only when it gave reputation, but for that of a capture */
  reputationBoost?: ReputationBoost;
  /** What those of the Camp got, once it is over */
  camp?: CampGrowth[];
  /** It was lost against a trainer, and the Protected streak has kept the streak */
  streakProtected?: boolean;
};

/** What giving up a battle leaves; `league` and `tournament`, only if it was one of theirs */
export type AbandonedBattle = {
  berries: EatenBerry[];
  league?: LeagueEnd;
  tournament?: TournamentEnd;
  /** It was against a trainer, and the Protected streak has kept the streak */
  streakProtected?: boolean;
};

/** The wild Pokémon caught; without `copy` it was not kept, as the Boxes were full */
export type BattleCatch = {
  copy: PokemonCopy | null;
  /** How many of its species there are now */
  quantity: number;
  reputationGained: number;
  /** What it held, which is in the Bag or paid */
  heldItem: CaughtItem | null;
  /** What the capture paid, without what was paid for the item */
  earned: Earnings;
  reputationBoost?: ReputationBoost | null;
};
