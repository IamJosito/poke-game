import { BattleEvent, MessageKey, SideId } from '../models/battle.model';
import {
  BattleAnimationsService,
  BlowId,
} from '../shared/BattleAnimations/battle-animations.service';
import type { Wait } from '../shared/BattleAnimations/own/own-scene';
import { Stage } from '../shared/BattleAnimations/scene';

/** The moves that take a turn to get ready, by what is told in it, and whether they hide the user */
const CHARGES: Partial<Record<MessageKey, { move: string; hides: boolean }>> = {
  DIVED: { move: 'dive', hides: true },
  DUG_UNDERGROUND: { move: 'dig', hides: true },
  CHARGING_SOLAR_BEAM: { move: 'solar-beam', hides: false },
  CHARGING_SKY_ATTACK: { move: 'sky-attack', hides: false },
};
const CHARGED = Object.values(CHARGES).map(({ move }) => move);

/** The moves that go on by themselves, shorter after the first turn, and the most they last */
const RAMPAGES = ['petal-dance', 'thrash', 'outrage', 'uproar'];
const RAMPAGE_TURNS = 3;

/** Why a Pokémon loses its turn, and with it the move it was in the middle of */
const INTERRUPTIONS: MessageKey[] = [
  'ASLEEP',
  'FROZEN',
  'PARALYZED',
  'FLINCHED',
  'HURT_ITSELF',
  'IMMOBILIZED_BY_LOVE',
];

/** A move in the middle of its turns */
interface Going {
  move: string;
  /** Its user cannot be seen until it comes out */
  hides: boolean;
  /** How many turns of a rampage have been seen; 0 when it is getting ready */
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

  constructor(
    private readonly animations: BattleAnimationsService,
    private readonly stage: (attacker: SideId) => Stage,
    private readonly signal: AbortSignal,
  ) {}

  /** What a Pokémon was doing is over, and it is seen again */
  leave(side: SideId): void {
    this.going[side]?.wait?.stop();
    delete this.going[side];
  }

  clear(): void {
    this.leave('PLAYER');
    this.leave('RIVAL');
  }

  /** The wait of a side ends its round, so the next part goes on from there */
  settled(side: SideId): Promise<void> {
    return this.going[side]?.wait?.settled() ?? Promise.resolve();
  }

  /** Ends what an event cuts, before it is told */
  follow(event: BattleEvent): void {
    if (event.type === 'move') {
      const foe = this.going[event.side === 'PLAYER' ? 'RIVAL' : 'PLAYER'];
      if (foe) {
        foe.last = false;
      }
    } else if (event.type === 'fainted' || event.type === 'switch') {
      this.leave(event.side);
    } else if (event.type === 'statusApplied' && event.status === 'CONFUSION') {
      // A rampage leaves its user confused right after its last turn
      const { turns = 0, last = false } = this.going[event.side] ?? {};
      if (turns && last) {
        this.leave(event.side);
      }
    } else if (event.type === 'message' && INTERRUPTIONS.includes(event.key)) {
      // Those that hide are told to come out right after
      if (!this.going[event.side]?.hides) {
        this.leave(event.side);
      }
    }
  }

  /** What a message says that a move does: it gets ready, or its user comes out without attacking */
  async tell(side: SideId, key: MessageKey): Promise<void> {
    if (key === 'SURFACED') {
      await this.missed(side);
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
    const parts = partsOf(move, before, told, sunny);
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
    const failed = told === 'FAILED' || told === 'NO_EFFECT';
    if (RAMPAGES.includes(move) && turns < RAMPAGE_TURNS && !failed) {
      this.going[side] = { move, hides: false, turns, last: true };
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
  if (CHARGED.includes(move)) {
    // With no turn before, it is the sun; or the page was loaded again meanwhile
    return [move === 'solar-beam' && !before && sunny ? 'sun' : '2'];
  }
  return before?.turns ? ['n'] : [];
}
