import { InjectionToken, Signal, WritableSignal } from '@angular/core';
import { ThrowName } from '../../models/battle.model';
import { PokemonDetail } from '../../models/pokemon-detail.model';
import { WildEncounter } from '../wild-encounter';
import { BallDefinition } from './balls/ball.model';
import { ThrowOutcome } from './capture-rules';

/** What the minigame needs to know of a species */
export type CatchDetail = Pick<PokemonDetail, 'id' | 'types' | 'captureRate' | 'stats' | 'sprites'>;

/** What the minigame needs of the encounter, which a battle gives in its own way */
export type CatchEncounter = Pick<
  WildEncounter,
  | 'mode'
  | 'wonKey'
  | 'arrived'
  | 'closing'
  | 'failedId'
  | 'berries'
  | 'caught'
  | 'searching'
  | 'searchFailed'
  | 'lost'
  | 'owned'
  | 'shown'
  | 'available'
  | 'level'
  | 'wildShiny'
  | 'wild'
  | 'stop'
  | 'search'
  | 'lookFor'
  | 'escape'
  | 'capture'
> & { detail: Signal<CatchDetail | null> };

/** The battle the ball is thrown in: it says how weak the Pokémon is and what each throw does */
export type BattleThrowTarget = {
  readonly name: Signal<string>;
  /** The sprite of the battlefield */
  readonly image: Signal<string>;
  readonly hp: Signal<{ left: number; max: number }>;
  readonly ball: Signal<BallDefinition | null>;
  /** The background of the battle, and what is said under the title of the place it is in, if any */
  readonly scene: Signal<string>;
  readonly place: Signal<string | null>;
  /** Another ball is being chosen, over the throw */
  readonly picking: WritableSignal<boolean>;
  /** Tells the server how the throw went, once; `null` when it could not be thrown */
  throwAt(ball: BallDefinition, quality: ThrowName): Promise<ThrowOutcome | null>;
  /** The throw is over, and the battle goes on */
  done(): void;
};

/** Only there when the minigame is played in the middle of a battle */
export const BATTLE_THROW = new InjectionToken<BattleThrowTarget>('BATTLE_THROW');
