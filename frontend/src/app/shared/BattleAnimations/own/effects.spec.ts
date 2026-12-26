import { battleStage } from '../../../testing/battle-stage';
import { fakeCanvas } from '../../../testing/fake-canvas';
import { EFFECTS } from './effects';
import { frameAt, Marks, OwnMove, withOver } from './frame';
import fire from './moves/fire';
import { OwnScene } from './own-scene';

const count = (marks: Marks) => Object.values(marks).reduce((all, some) => all + some.length, 0);

describe('the own effects of a battle', () => {
  beforeEach(() => fakeCanvas());

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  const place = () =>
    new OwnScene(battleStage(), EFFECTS['blow:normal'], {
      calm: false,
      sound: () => () => undefined,
    }).place;

  it('last and sound as designed', () => {
    expect(
      Object.entries<OwnMove>(EFFECTS).map(
        ([id, { duration, sounds }]) =>
          `${id} ${duration}: ${sounds.map(([at, sound]) => `${sound} ${at}`).join(', ')}`,
      ),
    ).toMatchSnapshot();
  });

  it('shows how the blow was over the move, without taking anything from it', () => {
    const [move, blow, spot] = [fire['ember'], EFFECTS['blow:critical'], place()];
    const both = withOver(move, blow, 0.46);

    expect(both.duration).toBe(1.45);
    expect(both.sounds).toEqual([
      [0.1, 'typeFire'],
      [0.54, 'impact'],
      [0.54, 'criticalHit'],
    ]);
    const before = frameAt(both.draw, 0.3, spot);
    expect(count(before.front)).toBe(count(frameAt(move.draw, 0.3, spot).front));
    const [alone, over, seen] = [
      frameAt(move.draw, 0.6, spot),
      frameAt(blow.draw, 0.6 - 0.46, spot),
      frameAt(both.draw, 0.6, spot),
    ];
    expect(count(seen.front)).toBe(count(alone.front) + count(over.front));
    expect(seen.light).toHaveLength(alone.light.length + over.light.length);
    expect(seen.d.x).toBeCloseTo(alone.d.x + over.d.x);
    expect(seen.flash).toBe(Math.max(alone.flash, over.flash));
    expect(seen.shake).toBe(over.shake);
  });

  it('goes on with the blow when the move is over', () => {
    const both = withOver(EFFECTS['blow:normal'], EFFECTS['hp:heal'], 0.5);
    expect(both.duration).toBe(1.6);
    expect(count(frameAt(both.draw, 1, place()).front)).toBeGreaterThan(0);
  });
});
