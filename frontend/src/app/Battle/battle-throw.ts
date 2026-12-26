import { computed, inject, Injectable, signal } from '@angular/core';
import { EMPTY } from 'rxjs';
import { captureRateOf } from '../Minigames/wild-weights';
import { ThrowOutcome } from '../Minigames/CircleCatch/capture-rules';
import { BallInventoryService } from '../Minigames/CircleCatch/ball-inventory.service';
import { BallDefinition } from '../Minigames/CircleCatch/balls/ball.model';
import { BattleThrowTarget, CatchEncounter } from '../Minigames/CircleCatch/battle-target';
import { Battle, BattleMember, ThrowName } from '../models/battle.model';
import { Pokemon } from '../models/pokemon.model';
import { battleSprite } from './battle-view';

/** Sends a throw and gives what came of it, or `null` when it could not be thrown */
type Thrower = (ball: BallDefinition, quality: ThrowName) => Promise<ThrowOutcome | null>;

/** What the screen of the battle does for the throws */
export type ThrowHooks = {
  name: (member: BattleMember) => string;
  /** The base speed of its species, which sets the pace it moves at */
  speed: (member: BattleMember) => number;
  throwAt: Thrower;
  scene: () => string;
  place: () => string | null;
  /** The throw has been seen to its end, so the battle goes on */
  done: () => void;
};

const NONE = signal(null).asReadonly();
const NEVER = signal(false).asReadonly();
const ALWAYS = signal(true).asReadonly();

/**
 * The wild Pokémon of the battle as the throwing minigame wants it. The minigame is the one of the
 * captures, which gets this in the place of its encounter: the battle decides what each throw does.
 */
@Injectable()
export class BattleThrow implements CatchEncounter, BattleThrowTarget {
  private readonly inventory = inject(BallInventoryService);
  private hooks: ThrowHooks | null = null;

  private readonly rival = signal<BattleMember | null>(null);
  private readonly inHand = signal<BallDefinition | null>(null);
  /** The balls are being chosen from, over the battle or over the throw */
  readonly picking = signal(false);
  /** The ball in the hand; `null` while the battle is seen instead of the throw */
  readonly ball = this.inHand.asReadonly();

  readonly mode = 'story' as const;
  readonly wonKey = 'capture.caught' as const;
  readonly arrived = EMPTY;
  readonly closing = NONE;
  readonly failedId = NONE;
  readonly berry = NONE;
  readonly caught = NEVER;
  readonly searching = NEVER;
  readonly searchFailed = NEVER;
  readonly lost = NEVER;
  readonly owned = ALWAYS;
  readonly shown = ALWAYS;
  readonly available = signal<Pokemon[]>([]).asReadonly();

  readonly name = computed(() => {
    const member = this.rival();
    return member ? (this.hooks?.name(member) ?? '') : '';
  });
  /** As it is seen on the battlefield, also when it has turned into another one */
  readonly image = computed(() => {
    const member = this.rival();
    const seen = member?.transformedInto ?? member;
    return seen ? battleSprite(seen.pokemonId, { shiny: seen.shiny }) : '';
  });
  readonly hp = computed(() => {
    const member = this.rival();
    return member ? { left: member.hp, max: member.maxHp } : { left: 1, max: 1 };
  });
  readonly scene = computed(() => this.hooks!.scene());
  readonly place = computed(() => this.hooks!.place());
  readonly level = computed(() => this.rival()?.level ?? null);
  readonly wildShiny = computed(() => !!this.rival()?.shiny);
  readonly wild = computed((): Pokemon | null => {
    const member = this.rival();
    const image = this.image();
    return (
      member && {
        id: member.pokemonId,
        name: this.name(),
        displayName: this.name(),
        artworkUrl: image,
        spriteUrl: image,
      }
    );
  });
  readonly detail = computed(() => {
    const member = this.rival();
    return (
      member && {
        id: member.pokemonId,
        types: member.types,
        captureRate: captureRateOf(member.pokemonId) ?? 0,
        stats: [{ name: 'speed' as const, value: this.hooks?.speed(member) ?? 0 }],
        sprites: [],
      }
    );
  });

  attach(hooks: ThrowHooks): void {
    this.hooks = hooks;
  }

  /** Takes a ball to throw it at the wild one of [battle] */
  aim(battle: Battle, ball: BallDefinition): void {
    this.rival.set(battle.rival.members[battle.rival.active]);
    this.inventory.remember(ball);
    this.picking.set(false);
    this.inHand.set(ball);
  }

  throwAt(ball: BallDefinition, quality: ThrowName): Promise<ThrowOutcome | null> {
    return this.hooks!.throwAt(ball, quality);
  }

  done(): void {
    this.hooks!.done();
  }

  /** Back to the battle, which costs nothing */
  readonly stop = (): void => {
    this.picking.set(false);
    this.inHand.set(null);
  };

  // There is no other one to look for, and the battle keeps what is caught
  readonly search = (): void => undefined;
  readonly lookFor = (): void => undefined;
  readonly escape = (): void => undefined;
  readonly capture = (): Promise<void> => Promise.resolve();
}
