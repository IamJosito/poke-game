import { BattleEvent, MessageKey, SideId } from '../models/battle.model';
import {
  BattleAnimationsService,
  BlowId,
} from '../shared/BattleAnimations/battle-animations.service';
import type { Wait } from '../shared/BattleAnimations/own/own-scene';
import { Stage } from '../shared/BattleAnimations/stage';

/** The moves that take a turn to get ready, by what is told in it, and whether they hide the user */
const CHARGES: Partial<Record<MessageKey, { move: string; hides: boolean }>> = {
  DIVED: { move: 'dive', hides: true },
  DUG_UNDERGROUND: { move: 'dig', hides: true },
  CHARGING_SOLAR_BEAM: { move: 'solar-beam', hides: false },
  CHARGING_SKY_ATTACK: { move: 'sky-attack', hides: false },
  SPRANG_UP: { move: 'bounce', hides: true },
  CHARGING_ELECTRO_SHOT: { move: 'electro-shot', hides: false },
  FLEW_UP: { move: 'fly', hides: true },
  CHARGING_FREEZE_SHOCK: { move: 'freeze-shock', hides: false },
  CHARGING_GEOMANCY: { move: 'geomancy', hides: false },
  CHARGING_ICE_BURN: { move: 'ice-burn', hides: false },
  CHARGING_METEOR_BEAM: { move: 'meteor-beam', hides: false },
  VANISHED_PHANTOM: { move: 'phantom-force', hides: true },
  CHARGING_RAZOR_WIND: { move: 'razor-wind', hides: false },
  VANISHED_SHADOW: { move: 'shadow-force', hides: true },
  TUCKED_HEAD: { move: 'skull-bash', hides: false },
  TAKEN_UP: { move: 'sky-drop', hides: true },
  CHARGING_SOLAR_BLADE: { move: 'solar-blade', hides: false },
};
const CHARGED = Object.values(CHARGES).map(({ move }) => move);
/** Takes the other one up too; without it, its user goes on up there as with Fly */
const SKY_DROP = 'sky-drop';
/** Those that hide are told to come out of where they were */
const COMING_BACK: MessageKey[] = ['SURFACED', 'CAME_DOWN', 'REAPPEARED'];

/** The moves that go on by themselves, shorter after the first turn, and the most they last */
const RAMPAGES = ['petal-dance', 'thrash', 'outrage', 'raging-fury', 'uproar'];
const RAMPAGE_TURNS = 3;
/** Always lasts all of them, and calms down after the last one */
const UPROAR = 'uproar';

/** The moves that leave their user resting the turn after */
const TIRING = [
  'hyper-beam',
  'giga-impact',
  'blast-burn',
  'eternabeam',
  'frenzy-plant',
  'hydro-cannon',
  'meteor-assault',
  'prismatic-laser',
  'roar-of-time',
  'rock-wrecker',
];
/** The moves that make their user use another one, which is told right after */
const CALLING = ['metronome', 'copycat', 'sleep-talk', 'me-first'];
/** How much Stockpile keeps, and how loud Echoed Voice gets */
const MOST_KEPT = 3;
const LOUDEST = 5;

/** The moves that grow each time they hit in a row: how many sizes they have, and how long they go on */
const GROWING: Record<string, { sizes: number; turns: number }> = {
  rollout: { sizes: 5, turns: 5 },
  'ice-ball': { sizes: 5, turns: 5 },
  'fury-cutter': { sizes: 3, turns: Infinity },
};

/** What gets ready at the start of a turn, or takes hits to give them back later: it leaves nothing on screen */
const READYING: Partial<Record<MessageKey, string>> = {
  BIDING: 'bide:1',
  HEATING_BEAK: 'beak-blast:1',
  SETTING_TRAP: 'shell-trap:1',
};

/** What was foreseen two turns before */
const FORESEEN: Partial<Record<MessageKey, string>> = {
  FUTURE_SIGHT_HIT: 'future-sight:hit',
  DOOM_DESIRE_HIT: 'doom-desire:hit',
};

/** Why a Pokémon loses its turn, and with it the move it was in the middle of */
const INTERRUPTIONS: MessageKey[] = [
  'ASLEEP',
  'FROZEN',
  'PARALYZED',
  'FLINCHED',
  'HURT_ITSELF',
  'IMMOBILIZED_BY_LOVE',
  'GRAVITY_STOPS',
  'DISABLED_STOPS',
  'TAUNT_STOPS',
  'SEAL_STOPS',
  'NO_PP_LEFT',
  'SILENCE_STOPS',
  'HEAL_BLOCK_STOPS',
  'HELD_ALOFT',
];

/** What tells that a move has not reached its target */
const STOPS: MessageKey[] = [
  'FAILED',
  'NO_EFFECT',
  'SHIELDED',
  'QUICK_GUARD_HELD',
  'WIDE_GUARD_HELD',
  'TRAP_UNSPRUNG',
  'CRAFTY_SHIELD_HELD',
  'MAT_BLOCK_HELD',
  'GIVEN_BACK',
  'SNATCHED',
  'TOO_HEAVY',
  'POWDER_EXPLODED',
];

/** What is told of a Pokémon that has its turn and does not use a move */
const IDLE_TURNS: MessageKey[] = [
  ...INTERRUPTIONS,
  'RECHARGING',
  'BIDING',
  ...(Object.keys(CHARGES) as MessageKey[]),
];

/** A move in the middle of its turns */
interface Going {
  move: string;
  /** Its user cannot be seen until it comes out */
  hides: boolean;
  /** How many turns of a rampage or a growing move have been seen; 0 when it is getting ready */
  turns: number;
  /** Nobody else has moved since */
  last: boolean;
  wait?: Wait;
}

/**
 * Chooses which part of a move is seen in each turn, as the design has one for each: `dive:1`,
 * then `dive:wait` until its next turn, and `dive:2`. What has no parts is played whole
 */
export class MoveTurns {
  private readonly going: Partial<Record<SideId, Going>> = {};
  /** The last move of each side that has to rest after it */
  private readonly tiring: Partial<Record<SideId, string>> = {};
  /** How many times each side has used Stockpile and still keeps it */
  private readonly kept: Partial<Record<SideId, number>> = {};
  /** Those whose uproar has ended in this turn */
  private readonly calming = new Set<SideId>();
  /** Nothing tells that a turn starts: it does when somebody acts again */
  private turn = 0;
  private readonly acted = new Set<SideId>();
  /** Who is about to use the move another one has called, in the same turn */
  private calling?: SideId;
  /** The last turn of Echoed Voice, which is the same one for both sides */
  private echo = { turn: 0, times: 0 };

  constructor(
    private readonly animations: BattleAnimationsService,
    private readonly stage: (attacker: SideId) => Stage,
    private readonly signal: AbortSignal,
  ) {}

  /** What a Pokémon was doing is over, and it is seen again */
  leave(side: SideId): void {
    this.going[side]?.wait?.stop();
    delete this.going[side];
    this.calming.delete(side);
  }

  clear(): void {
    for (const side of ['PLAYER', 'RIVAL'] as const) {
      this.leave(side);
      delete this.kept[side];
    }
    this.echo.times = 0;
  }

  /** The turn is over: who ended its uproar in it calms down */
  async calmDown(): Promise<void> {
    for (const side of [...this.calming]) {
      this.calming.delete(side);
      await this.part(side, `${UPROAR}:end`);
    }
  }

  /** The wait of a side ends its round, so the next part goes on from there */
  settled(side: SideId): Promise<void> {
    return this.going[side]?.wait?.settled() ?? Promise.resolve();
  }

  /** Ends what an event cuts, before it is told */
  follow(event: BattleEvent): void {
    if (event.type === 'move' || (event.type === 'message' && IDLE_TURNS.includes(event.key))) {
      if (this.acted.has(event.side) && this.calling !== event.side) {
        this.turn++;
        this.acted.clear();
      }
      this.acted.add(event.side);
      this.calling = event.type === 'move' && CALLING.includes(event.move) ? event.side : undefined;
    }
    if (event.type === 'move') {
      const foe = this.going[event.side === 'PLAYER' ? 'RIVAL' : 'PLAYER'];
      if (foe) {
        foe.last = false;
      }
    } else if (event.type === 'fainted' || event.type === 'switch') {
      this.leave(event.side);
      this.alone(event.side === 'PLAYER' ? 'RIVAL' : 'PLAYER');
      delete this.kept[event.side];
    } else if (event.type === 'statusApplied' && event.status === 'CONFUSION') {
      // A rampage leaves its user confused right after its last turn
      const { move = '', last = false } = this.going[event.side] ?? {};
      if (RAMPAGES.includes(move) && last) {
        this.leave(event.side);
      }
    } else if (event.type === 'message' && INTERRUPTIONS.includes(event.key)) {
      // Those that hide are told to come out right after
      if (!this.going[event.side]?.hides) {
        this.leave(event.side);
      }
    } else if (event.type === 'message' && event.key === 'GROUNDED') {
      // Gravity, or a hit, has brought it down
      if (this.going[event.side]?.hides) {
        this.leave(event.side);
      }
    }
  }

  /** The one it had taken up with it is no longer there, so it is seen again to faint */
  private alone(side: SideId): void {
    const going = this.going[side];
    if (going?.move !== SKY_DROP) {
      return;
    }
    going.wait?.stop();
    going.wait = undefined;
    void this.wait(side, going, 'fly:wait');
  }

  /** The page has been loaded again while `side` was out of sight */
  resume(side: SideId, move: string): Promise<void> {
    const going: Going = { move, hides: true, turns: 0, last: true };
    this.going[side] = going;
    return this.wait(side, going, `${move}:wait`);
  }

  /** Unless it is doing something else once it is ready */
  private async wait(side: SideId, going: Going, id: string): Promise<void> {
    const start = await this.animations.prepareWait(id, this.stage(side));
    if (this.going[side] === going && !this.signal.aborted) {
      going.wait = start?.();
    }
  }

  /**
   * What a message says that a move does: it gets ready, its user rests or comes out, or what was
   * foreseen two turns before reaches `side`
   */
  async tell(side: SideId, key: MessageKey): Promise<void> {
    const foreseen = FORESEEN[key];
    if (foreseen) {
      const foe = side === 'PLAYER' ? 'RIVAL' : 'PLAYER';
      await this.animations.playOwn(foreseen, this.stage(foe), this.signal);
      return;
    }
    const readying = READYING[key];
    if (readying) {
      await this.animations.playOwn(readying, this.stage(side), this.signal);
      return;
    }
    if (COMING_BACK.includes(key)) {
      await this.missed(side);
      return;
    }
    if (key === 'LET_GO') {
      await this.missed(side === 'PLAYER' ? 'RIVAL' : 'PLAYER');
      return;
    }
    if (key === 'RECHARGING' && this.tiring[side]) {
      await this.part(side, `${this.tiring[side]}:2`);
      return;
    }
    const charge = CHARGES[key];
    if (!charge) {
      return;
    }
    this.leave(side);
    const going: Going = { ...charge, turns: 0, last: true };
    this.going[side] = going;
    const stage = this.stage(side);
    const start = await this.animations.prepareWait(`${charge.move}:wait`, stage);
    await this.animations.playOwn(`${charge.move}:1`, stage, this.signal, {
      over: () => {
        if (this.going[side] === going) {
          going.wait = start?.();
        }
      },
    });
  }

  /**
   * The move of a side, whole or the part of this turn. `next` is what is told after it, and `blow`
   * how it hits, if it does. Tells whether the blow has been seen with it
   */
  async play(
    side: SideId,
    move: string,
    next: BattleEvent | undefined,
    sunny: boolean,
    blow?: BlowId,
  ): Promise<boolean> {
    const told = next?.type === 'message' ? next.key : undefined;
    const before = this.going[side]?.move === move ? this.going[side] : undefined;
    if (told === 'FAILED' && before?.hides && (await this.missed(side))) {
      return false;
    }
    const failed = !!told && STOPS.includes(told);
    if (move === SKY_DROP && failed && !before) {
      // It has not taken anybody up
      return false;
    }
    const times = this.timesOf(side, move, failed);
    const parts = times ? [`${times}`] : partsOf(move, before, told, sunny);
    let seen = parts.length > 0;
    let struck = false;
    for (const [index, part] of parts.entries()) {
      // The last part is the one that hits
      const hit = index === parts.length - 1 ? blow : undefined;
      seen &&= await this.part(side, `${move}:${part}`, hit, () => (struck = true));
    }
    this.leave(side);
    if (!seen) {
      struck = await this.animations.playMove(move, this.stage(side), this.signal, blow);
    }
    const turns = (before?.turns ?? 0) + 1;
    const most = RAMPAGES.includes(move) ? RAMPAGE_TURNS : (GROWING[move]?.turns ?? 0);
    if (turns < most && !failed) {
      this.going[side] = { move, hides: false, turns, last: true };
    } else if (move === UPROAR && !failed) {
      this.calming.add(side);
    }
    if (TIRING.includes(move)) {
      this.tiring[side] = move;
    }
    return struck;
  }

  /** The move does not get to attack: whoever hides comes out, which gives true if it is seen */
  async missed(side: SideId): Promise<boolean> {
    const going = this.going[side];
    const seen = !!going?.hides && (await this.part(side, `${going.move}:fail`));
    this.leave(side);
    return seen;
  }

  /**
   * Which part is seen of the moves that change with how many times they have been used. The server
   * does not tell it, so it is counted here; none when it is not known
   */
  private timesOf(side: SideId, move: string, failed: boolean): number | undefined {
    if (move === 'stockpile') {
      // It only fails when nothing more can be kept
      return (this.kept[side] = failed
        ? MOST_KEPT
        : Math.min((this.kept[side] ?? 0) + 1, MOST_KEPT));
    }
    if (move === 'spit-up' || move === 'swallow') {
      const kept = this.kept[side];
      delete this.kept[side];
      return kept;
    }
    if (move === 'echoed-voice') {
      const since = this.turn - this.echo.turn;
      const times = !this.echo.times || since > 1 ? 1 : this.echo.times + since;
      if (!failed) {
        this.echo = { turn: this.turn, times };
      }
      return Math.min(times, LOUDEST);
    }
    return undefined;
  }

  /** Takes the place of what was waiting, with no picture without either of them */
  private async part(
    side: SideId,
    id: string,
    blow?: BlowId,
    struck?: () => void,
  ): Promise<boolean> {
    await this.settled(side);
    return this.animations.playOwn(id, this.stage(side), this.signal, {
      shown: () => this.going[side]?.wait?.stop(),
      blow,
      struck,
    });
  }
}

/** None when it is seen whole */
function partsOf(
  move: string,
  before: Going | undefined,
  told: MessageKey | undefined,
  sunny: boolean,
): string[] {
  if (move === 'focus-punch') {
    // Nothing tells that it concentrates as the turn starts, so it is seen with the blow
    return told === 'LOST_FOCUS' ? ['fail'] : ['1', '2'];
  }
  if (move === 'shell-trap') {
    return [told === 'TRAP_UNSPRUNG' ? 'fail' : '2'];
  }
  if (move === 'bide') {
    // It has been getting ready since two turns before
    return ['2'];
  }
  if (CHARGED.includes(move)) {
    // With no turn before, it is the sun; or the page was loaded again meanwhile
    return [move === 'solar-beam' && !before && sunny ? 'sun' : '2'];
  }
  if (move in GROWING) {
    return [`${Math.min((before?.turns ?? 0) + 1, GROWING[move].sizes)}`];
  }
  return before?.turns ? ['n'] : [];
}
