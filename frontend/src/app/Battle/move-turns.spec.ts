import { BattleEvent, MessageKey, SideId } from '../models/battle.model';
import {
  BattleAnimationsService,
  PartLinks,
} from '../shared/BattleAnimations/battle-animations.service';
import { Stage } from '../shared/BattleAnimations/scene';
import { MoveTurns } from './move-turns';

/** The parts there are, as if other types had their animations */
const PARTS = [
  ...['1', 'wait', '2', 'fail'].flatMap((part) => [`dive:${part}`, `dig:${part}`]),
  ...['1', 'wait', '2', 'sun'].map((part) => `solar-beam:${part}`),
  'petal-dance:n',
  ...['1', '2', 'fail'].map((part) => `focus-punch:${part}`),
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

  it('concentrates and strikes, or loses its focus', async () => {
    const { use, message, seen } = setup();

    await use('PLAYER', 'focus-punch');
    await use('PLAYER', 'focus-punch', message('LOST_FOCUS', 'PLAYER'));

    expect(seen).toEqual(['focus-punch:1', 'focus-punch:2', 'focus-punch:fail']);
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
