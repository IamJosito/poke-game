import { BattleEvent } from '../models/battle.model';
import { shownBy } from './ability-shows';

const stat = (change: number, side: 'PLAYER' | 'RIVAL' = 'PLAYER'): BattleEvent => ({
  type: 'statChange',
  side,
  stat: 'ATTACK',
  change,
  stage: change,
});

describe('shownBy', () => {
  it('finds what the animation of an ability already shows, right after it', () => {
    const heal: BattleEvent = { type: 'heal', side: 'PLAYER', amount: 5, hp: 40 };
    expect(shownBy('intimidate', [stat(-1), stat(-1)])).toEqual([stat(-1)]);
    expect(shownBy('water-absorb', [heal])).toEqual([heal]);
    expect(shownBy('water-absorb', [stat(1)])).toEqual([]);
  });

  it('takes both stats of Weak Armor, and not that of the move after it', () => {
    expect(shownBy('weak-armor', [stat(-1), stat(2), stat(-1)])).toEqual([stat(-1), stat(2)]);
  });

  it('takes the two stats of Moody, and only the one of Speed Boost and Sap Sipper', () => {
    const both = [stat(2), stat(-1)];
    expect(shownBy('moody', [...both, stat(1)])).toEqual(both);
    expect(shownBy('speed-boost', [stat(1), stat(1)])).toEqual([stat(1)]);
    expect(shownBy('sap-sipper', both)).toEqual([stat(2)]);
  });

  it('takes the weather an ability brings, and the item that is stolen', () => {
    const rain: BattleEvent = { type: 'weather', phase: 'start', id: 'rain', turns: 5 };
    const sand: BattleEvent = { ...rain, id: 'sandstorm' };
    const stolen: BattleEvent = {
      type: 'itemMoved',
      side: 'PLAYER',
      pokemonId: 4,
      item: 'oran-berry',
      fate: 'STOLEN',
      emptied: 'RIVAL',
    };
    expect(shownBy('drizzle', [rain])).toEqual([rain]);
    expect(shownBy('sand-stream', [sand])).toEqual([sand]);
    expect(shownBy('pickpocket', [stolen])).toEqual([stolen]);
  });

  it('leaves the stat that Contrary turns the other way round in front of an Intimidate', () => {
    expect(shownBy('intimidate', [stat(1)])).toEqual([]);
  });

  it('leaves a stat that cannot change, and the status of those that do not show it', () => {
    const asleep: BattleEvent = { type: 'statusApplied', side: 'PLAYER', status: 'SLEEP' };
    expect(shownBy('intimidate', [stat(0)])).toEqual([]);
    expect(shownBy('effect-spore', [asleep])).toEqual([]);
    expect(shownBy('not-an-ability', [asleep])).toEqual([]);
    expect(shownBy('static', [])).toEqual([]);
  });
});
