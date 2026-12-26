import { BattleEvent, MessageKey, SideId } from '../models/battle.model';
import {
  BattleAnimationsService,
  PartLinks,
} from '../shared/BattleAnimations/battle-animations.service';
import { Stage } from '../shared/BattleAnimations/stage';
import { MoveTurns } from './move-turns';

/** The moves that leave their user resting, besides Hyper Beam and Giga Impact */
const RESTING = [
  'blast-burn',
  'eternabeam',
  'frenzy-plant',
  'hydro-cannon',
  'meteor-assault',
  'prismatic-laser',
  'roar-of-time',
  'rock-wrecker',
];

/** The parts there are, as if other types had their animations */
const PARTS = [
  ...['1', 'wait', '2', 'fail'].flatMap((part) => [`dive:${part}`, `dig:${part}`]),
  ...['1', 'wait', '2', 'sun'].map((part) => `solar-beam:${part}`),
  ...[
    'fly',
    'bounce',
    'phantom-force',
    'shadow-force',
    'sky-drop',
    'geomancy',
    'razor-wind',
  ].flatMap((move) => ['1', 'wait', '2'].map((part) => `${move}:${part}`)),
  // The second turn of these is the whole move
  ...['electro-shot', 'solar-blade'].flatMap((move) => [`${move}:1`, `${move}:wait`]),
  'petal-dance:n',
  ...['1', '2', 'fail'].map((part) => `focus-punch:${part}`),
  ...['n', 'end'].map((part) => `uproar:${part}`),
  ...['hyper-beam:2', 'giga-impact:2'],
  ...RESTING.map((move) => `${move}:2`),
  ...['1', '2', '3'].flatMap((n) => [`stockpile:${n}`, `spit-up:${n}`, `swallow:${n}`]),
  ...['1', '2', '3', '4', '5'].map((n) => `echoed-voice:${n}`),
  ...['1', '2', '3', '4', '5'].map((part) => `rollout:${part}`),
  ...['1', '2', '3', '4', '5'].map((part) => `ice-ball:${part}`),
  ...['1', '2', '3'].map((part) => `fury-cutter:${part}`),
  'future-sight:hit',
  ...['1', '2'].map((part) => `bide:${part}`),
  'beak-blast:1',
  ...['1', '2', 'fail'].map((part) => `shell-trap:${part}`),
];

describe('MoveTurns', () => {
  function setup(parts = PARTS) {
    const seen: string[] = [];
    let waiting = 0;
    const animations = {
      playMove: async (id: string) => void seen.push(id),
      playOwn: async (id: string, _: Stage, signal: AbortSignal, links: PartLinks = {}) => {
        if (!parts.includes(id)) {
          return false;
        }
        seen.push(id);
        links.shown?.();
        if (!signal.aborted) {
          links.over?.();
        }
        return true;
      },
      prepareWait: async (id: string) =>
        parts.includes(id)
          ? () => {
              let on = true;
              waiting++;
              seen.push(id);
              return {
                settled: async () => void seen.push('settled'),
                stop: () => {
                  waiting -= on ? 1 : 0;
                  on = false;
                },
              };
            }
          : null,
    } as unknown as BattleAnimationsService;
    const abort = new AbortController();
    const turns = new MoveTurns(animations, () => ({}) as Stage, abort.signal);
    const use = async (side: SideId, move: string, next?: BattleEvent, sunny = false) => {
      turns.follow({ type: 'move', side, move });
      await turns.play(side, move, next, sunny);
    };
    const message = (key: MessageKey, side: SideId = 'RIVAL'): BattleEvent => ({
      type: 'message',
      key,
      side,
    });
    return { turns, use, message, seen, abort, waiting: () => waiting };
  }

  it('hides, waits while the other one moves, and comes out attacking', async () => {
    const { turns, use, seen, waiting } = setup();

    await turns.tell('RIVAL', 'DIVED');
    await use('PLAYER', 'surf');
    expect(waiting()).toBe(1);
    await use('RIVAL', 'dive');

    expect(seen).toEqual(['dive:1', 'dive:wait', 'surf', 'settled', 'dive:2']);
    expect(waiting()).toBe(0);
  });

  it.each(['missed', 'failed', 'interrupted'])('comes out with no attack when %s', async (how) => {
    const { turns, use, message, seen, waiting } = setup();
    await turns.tell('RIVAL', 'DUG_UNDERGROUND');

    if (how === 'missed') {
      expect(await turns.missed('RIVAL')).toBe(true);
    } else if (how === 'failed') {
      await use('RIVAL', 'dig', message('FAILED'));
    } else {
      turns.follow(message('FLINCHED'));
      expect(waiting()).toBe(1);
      await turns.tell('RIVAL', 'SURFACED');
    }

    expect(seen).toEqual(['dig:1', 'dig:wait', 'settled', 'dig:fail']);
    expect(waiting()).toBe(0);
  });

  it.each([
    ['FLEW_UP', 'fly'],
    ['SPRANG_UP', 'bounce'],
    ['VANISHED_PHANTOM', 'phantom-force'],
    ['VANISHED_SHADOW', 'shadow-force'],
    ['TAKEN_UP', 'sky-drop'],
    ['CHARGING_GEOMANCY', 'geomancy'],
    ['CHARGING_RAZOR_WIND', 'razor-wind'],
    ['CHARGING_ELECTRO_SHOT', 'electro-shot', true],
    ['CHARGING_SOLAR_BLADE', 'solar-blade', true],
  ] as const)('sees %s in the parts of %s', async (key, move, ...[whole]: readonly boolean[]) => {
    const { turns, use, seen, waiting } = setup();
    await turns.tell('RIVAL', key);
    expect(waiting()).toBe(1);
    await use('RIVAL', move);
    expect(seen.filter((id) => id !== 'settled')).toEqual([
      `${move}:1`,
      `${move}:wait`,
      whole ? move : `${move}:2`,
    ]);
    expect(waiting()).toBe(0);
  });

  it('comes back when it is brought down, stopped or its user faints', async () => {
    for (const end of ['GROUNDED', 'CAME_DOWN', 'fainted'] as const) {
      const { turns, message, waiting } = setup();
      await turns.tell('RIVAL', 'FLEW_UP');
      if (end === 'fainted') {
        turns.follow({ type: 'fainted', side: 'RIVAL' });
      } else {
        turns.follow(message(end));
        await turns.tell('RIVAL', end);
      }
      expect(waiting()).toBe(0);
    }
  });

  it('takes nobody up when Sky Drop fails, and lets go who is up there', async () => {
    const { turns, use, message, seen, waiting } = setup();
    await use('RIVAL', 'sky-drop', message('TOO_HEAVY', 'PLAYER'));
    expect(seen).toEqual([]);

    await turns.tell('RIVAL', 'TAKEN_UP');
    turns.follow({ type: 'fainted', side: 'PLAYER' });
    await Promise.resolve();
    // Its user is still up there, alone
    expect(seen.at(-1)).toBe('fly:wait');
    expect(waiting()).toBe(1);
    await turns.tell('PLAYER', 'LET_GO');
    expect(waiting()).toBe(0);
  });

  it('goes on out of sight after a reload', async () => {
    const { turns, use, seen, waiting } = setup();
    await turns.resume('RIVAL', 'fly');
    expect(waiting()).toBe(1);
    await use('RIVAL', 'fly');
    expect(seen).toEqual(['fly:wait', 'settled', 'fly:2']);
    expect(waiting()).toBe(0);
  });

  it('takes one turn or two for Solar Beam, as the sun says', async () => {
    const { turns, use, message, seen, waiting } = setup();

    await use('RIVAL', 'solar-beam', undefined, true);
    await turns.tell('RIVAL', 'CHARGING_SOLAR_BEAM');
    // The sun may come out meanwhile
    await use('RIVAL', 'solar-beam', undefined, true);
    expect(seen).toEqual([
      'solar-beam:sun',
      'solar-beam:1',
      'solar-beam:wait',
      'settled',
      'solar-beam:2',
    ]);

    // What was told before the page was loaded again is not known
    seen.length = 0;
    await use('RIVAL', 'solar-beam');
    expect(seen).toEqual(['solar-beam:2']);

    await turns.tell('RIVAL', 'CHARGING_SOLAR_BEAM');
    turns.follow(message('PARALYZED'));
    expect(waiting()).toBe(0);
    expect(await turns.missed('RIVAL')).toBe(false);
  });

  it('is whole in the first turn of a rampage, and short in the others', async () => {
    const { turns, use, message, seen } = setup();
    const confused: BattleEvent = { type: 'statusApplied', side: 'RIVAL', status: 'CONFUSION' };
    const dance = (next?: BattleEvent) => use('RIVAL', 'petal-dance', next);

    // Three turns at most
    for (let turn = 0; turn < 4; turn++) {
      await dance();
    }
    expect(seen.splice(0)).toEqual([
      'petal-dance',
      'petal-dance:n',
      'petal-dance:n',
      'petal-dance',
    ]);

    // Its own confusion ends it, and that of the other one does not
    await use('PLAYER', 'confuse-ray');
    turns.follow(confused);
    await dance();
    turns.follow(confused);
    await dance();
    expect(seen.splice(0)).toEqual(['confuse-ray', 'petal-dance:n', 'petal-dance']);

    // Failing, or a lost turn, ends it too
    await dance(message('NO_EFFECT'));
    await dance();
    turns.follow(message('ASLEEP'));
    await dance();
    expect(seen).toEqual(['petal-dance:n', 'petal-dance', 'petal-dance']);
  });

  it('grows each time it hits in a row', async () => {
    const { turns, use, message, seen } = setup();
    const times = async (count: number, move: string) => {
      for (let turn = 0; turn < count; turn++) {
        await use('RIVAL', move);
      }
      return seen.splice(0).map((id) => id.replace(`${move}:`, ''));
    };

    // Rollout and Ice Ball stop after five turns, and Fury Cutter goes on as big as it gets
    expect(await times(6, 'rollout')).toEqual(['1', '2', '3', '4', '5', '1']);
    expect(await times(6, 'ice-ball')).toEqual(['1', '2', '3', '4', '5', '1']);
    expect(await times(5, 'fury-cutter')).toEqual(['1', '2', '3', '3', '3']);

    // Another move, a failure, a lost turn or a miss end it; being left confused does not
    await use('RIVAL', 'surf');
    seen.length = 0;
    expect(await times(2, 'fury-cutter')).toEqual(['1', '2']);
    turns.follow({ type: 'statusApplied', side: 'RIVAL', status: 'CONFUSION' });
    await use('RIVAL', 'fury-cutter', message('NO_EFFECT'));
    expect(seen.splice(0)).toEqual(['fury-cutter:3']);
    expect(await times(1, 'fury-cutter')).toEqual(['1']);
    turns.follow(message('PARALYZED'));
    expect(await times(2, 'fury-cutter')).toEqual(['1', '2']);
    // So does a move that protects the target, and Gravity
    await use('RIVAL', 'fury-cutter', message('SHIELDED', 'PLAYER'));
    expect(seen.splice(0)).toEqual(['fury-cutter:3']);
    expect(await times(2, 'fury-cutter')).toEqual(['1', '2']);
    turns.follow(message('GRAVITY_STOPS'));
    expect(await times(2, 'fury-cutter')).toEqual(['1', '2']);
    expect(await turns.missed('RIVAL')).toBe(false);
    expect(await times(1, 'fury-cutter')).toEqual(['1']);
  });

  it('strikes with what was foreseen, from the other side', async () => {
    const seen: unknown[] = [];
    const animations = {
      playOwn: async (id: string, stage: Stage) => seen.push([id, stage]) > 0,
    } as unknown as BattleAnimationsService;
    const stage = (attacker: SideId) => attacker as unknown as Stage;
    const turns = new MoveTurns(animations, stage, new AbortController().signal);

    await turns.tell('PLAYER', 'FUTURE_SIGHT_HIT');
    await turns.tell('RIVAL', 'FUTURE_SIGHT_HIT');
    await turns.tell('RIVAL', 'DOOM_DESIRE_HIT');

    expect(seen).toEqual([
      ['future-sight:hit', 'RIVAL'],
      ['future-sight:hit', 'PLAYER'],
      ['doom-desire:hit', 'PLAYER'],
    ]);
  });

  it('concentrates and strikes, or loses its focus', async () => {
    const { use, message, seen } = setup();

    await use('PLAYER', 'focus-punch');
    await use('PLAYER', 'focus-punch', message('LOST_FOCUS', 'PLAYER'));

    expect(seen).toEqual(['focus-punch:1', 'focus-punch:2', 'focus-punch:fail']);
  });

  it('calms down as the turn in which an uproar ends is over', async () => {
    const { turns, use, message, seen } = setup();
    const shout = async (next?: BattleEvent) => {
      await use('RIVAL', 'uproar', next);
      await turns.calmDown();
    };

    for (let turn = 0; turn < 4; turn++) {
      await shout();
    }
    expect(seen.splice(0)).toEqual(['uproar', 'uproar:n', 'uproar:n', 'uproar:end', 'uproar']);

    // Not when it is cut, nor when its user is not there any more
    await shout(message('NO_EFFECT'));
    await shout();
    await shout();
    await use('RIVAL', 'uproar');
    turns.follow({ type: 'fainted', side: 'RIVAL' });
    await turns.calmDown();
    expect(seen).toEqual(['uproar:n', 'uproar', 'uproar:n', 'uproar:n']);
  });

  it('rests after the moves that need it, if they were seen', async () => {
    const { turns, use, seen } = setup();

    await turns.tell('RIVAL', 'RECHARGING');
    await use('RIVAL', 'giga-impact');
    await use('PLAYER', 'hyper-beam');
    await turns.tell('RIVAL', 'RECHARGING');
    await turns.tell('PLAYER', 'RECHARGING');

    expect(seen.splice(0)).toEqual(['giga-impact', 'hyper-beam', 'giga-impact:2', 'hyper-beam:2']);
    for (const move of RESTING) {
      await use('RIVAL', move);
      await turns.tell('RIVAL', 'RECHARGING');
    }
    expect(seen).toEqual(RESTING.flatMap((move) => [move, `${move}:2`]));
  });

  it('counts what Stockpile keeps until it is used or its user leaves', async () => {
    const { turns, use, message, seen } = setup();

    await use('RIVAL', 'stockpile');
    await use('RIVAL', 'stockpile');
    await use('RIVAL', 'spit-up');
    await use('RIVAL', 'stockpile');
    await use('RIVAL', 'swallow');
    // It has nothing left
    await use('RIVAL', 'swallow');
    expect(seen.splice(0)).toEqual([
      'stockpile:1',
      'stockpile:2',
      'spit-up:2',
      'stockpile:1',
      'swallow:1',
      'swallow',
    ]);

    // It was full, though the page was loaded again since
    await use('PLAYER', 'stockpile', message('FAILED', 'PLAYER'));
    await use('RIVAL', 'stockpile');
    turns.follow({ type: 'switch', side: 'RIVAL', from: 0, to: 1 });
    await use('RIVAL', 'stockpile');
    await use('PLAYER', 'swallow');
    turns.clear();
    await use('RIVAL', 'stockpile');
    expect(seen).toEqual(['stockpile:3', 'stockpile:1', 'stockpile:1', 'swallow:3', 'stockpile:1']);
  });

  it('gets louder each turn in a row that somebody uses Echoed Voice', async () => {
    const { turns, use, message, seen } = setup();
    const echoes = () => seen.splice(0).filter((id) => id.startsWith('echoed'));

    for (let turn = 0; turn < 6; turn++) {
      await use('PLAYER', 'echoed-voice');
      await use('RIVAL', 'tackle');
    }
    expect(echoes().map((id) => id.at(-1))).toEqual(['1', '2', '3', '4', '5', '5']);

    // Both in the same turn, and then only the other one
    turns.clear();
    await use('PLAYER', 'echoed-voice');
    await use('RIVAL', 'echoed-voice');
    await use('PLAYER', 'tackle');
    await use('RIVAL', 'echoed-voice');
    expect(echoes()).toEqual(['echoed-voice:1', 'echoed-voice:1', 'echoed-voice:2']);

    // A lost turn, or one with no effect, starts it again
    turns.follow(message('PARALYZED'));
    await use('RIVAL', 'echoed-voice');
    await use('RIVAL', 'echoed-voice', message('NO_EFFECT'));
    await use('RIVAL', 'echoed-voice');
    expect(echoes()).toEqual(['echoed-voice:1', 'echoed-voice:2', 'echoed-voice:1']);
  });

  it('stores energy for two turns with Bide and then lets it go', async () => {
    const { turns, use, message, seen, waiting } = setup();
    for (let turn = 0; turn < 2; turn++) {
      turns.follow(message('BIDING'));
      await turns.tell('RIVAL', 'BIDING');
      await use('PLAYER', 'tackle');
    }
    await use('RIVAL', 'bide');
    expect(seen).toEqual(['bide:1', 'tackle', 'bide:1', 'tackle', 'bide:2']);
    expect(waiting()).toBe(0);
  });

  it('gets Beak Blast and Shell Trap ready before anybody moves', async () => {
    const { turns, use, message, seen } = setup();
    await turns.tell('RIVAL', 'HEATING_BEAK');
    await use('PLAYER', 'tackle');
    await use('RIVAL', 'beak-blast');
    expect(seen.splice(0)).toEqual(['beak-blast:1', 'tackle', 'beak-blast']);

    await turns.tell('RIVAL', 'SETTING_TRAP');
    await use('RIVAL', 'shell-trap');
    await turns.tell('RIVAL', 'SETTING_TRAP');
    await use('RIVAL', 'shell-trap', message('TRAP_UNSPRUNG'));
    expect(seen).toEqual(['shell-trap:1', 'shell-trap:2', 'shell-trap:1', 'shell-trap:fail']);
  });

  it('counts a turn once when a move calls another one', async () => {
    const { use, seen } = setup();
    for (let turn = 0; turn < 3; turn++) {
      await use('PLAYER', 'metronome');
      await use('PLAYER', 'echoed-voice');
      await use('RIVAL', 'tackle');
    }
    expect(seen.filter((id) => id.startsWith('echoed'))).toEqual([
      'echoed-voice:1',
      'echoed-voice:2',
      'echoed-voice:3',
    ]);
  });

  it('goes on part by part with a move of two turns that another one has called', async () => {
    const { turns, use, message, seen, waiting } = setup();
    await use('RIVAL', 'metronome');
    const dug = message('DUG_UNDERGROUND');
    turns.follow(dug);
    await turns.tell('RIVAL', 'DUG_UNDERGROUND');
    expect(waiting()).toBe(1);
    await use('RIVAL', 'dig');
    expect(seen).toEqual(['metronome', 'dig:1', 'dig:wait', 'settled', 'dig:2']);
    expect(waiting()).toBe(0);
  });

  it('plays whole what has no parts yet', async () => {
    const { turns, use, seen } = setup([]);

    await turns.tell('RIVAL', 'CHARGING_SKY_ATTACK');
    await use('RIVAL', 'sky-attack');
    await use('RIVAL', 'thrash');
    await use('RIVAL', 'thrash');

    expect(seen).toEqual(['sky-attack', 'thrash', 'thrash']);
  });

  it('leaves nothing waiting when who hides faints or leaves, or the battle ends', async () => {
    const { turns, abort, seen, waiting } = setup();
    const ends: (() => void)[] = [
      () => turns.follow({ type: 'fainted', side: 'RIVAL' }),
      () => turns.follow({ type: 'switch', side: 'RIVAL', from: 0, to: 1 }),
      () => turns.clear(),
    ];
    for (const end of ends) {
      await turns.tell('RIVAL', 'DIVED');
      expect(waiting()).toBe(1);
      end();
      expect(waiting()).toBe(0);
    }

    // Gone while it was hiding
    seen.length = 0;
    const hiding = turns.tell('RIVAL', 'DIVED');
    turns.clear();
    await hiding;
    abort.abort();
    await turns.tell('RIVAL', 'DIVED');
    expect(seen).toEqual(['dive:1', 'dive:1']);
    expect(waiting()).toBe(0);
  });

  it('shows how the blow was over the last part, the one that hits', async () => {
    const blows: unknown[] = [];
    const animations = {
      playOwn: async (id: string, _: Stage, __: AbortSignal, links: PartLinks = {}) => {
        blows.push([id, links.blow]);
        links.shown?.();
        if (links.blow) {
          links.struck?.();
        }
        return true;
      },
    } as unknown as BattleAnimationsService;
    const signal = new AbortController().signal;
    const turns = new MoveTurns(animations, () => ({}) as Stage, signal);

    expect(await turns.play('PLAYER', 'focus-punch', undefined, false, 'blow:critical')).toBe(true);
    expect(await turns.play('PLAYER', 'focus-punch', undefined, false)).toBe(false);

    expect(blows).toEqual([
      ['focus-punch:1', undefined],
      ['focus-punch:2', 'blow:critical'],
      ['focus-punch:1', undefined],
      ['focus-punch:2', undefined],
    ]);
  });
});
