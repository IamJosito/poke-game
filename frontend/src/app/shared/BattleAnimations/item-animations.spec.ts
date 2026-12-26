import { gsap } from 'gsap';
import catalog from '../../catalog/pokedex-catalog.json';
import type { PokemonType } from '../../models/pokemon-detail.model';
import { battleStage } from '../../testing/battle-stage';
import { fakeCanvas } from '../../testing/fake-canvas';
import { EFFECT_AT, itemAnimation, ItemPart } from './item-animations';
import { frameAt, Frame } from './own/frame';
import { OwnScene } from './own/own-scene';

const PARTS: ItemPart[] = ['boost', 'protect', 'break', 'heal', 'raise'];
const TYPES = [...new Set(Object.values(catalog.moves).map(({ type }) => type))] as PokemonType[];

describe('the animations of the items', () => {
  beforeEach(() => fakeCanvas());

  afterEach(() => {
    gsap.globalTimeline.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  const options = { calm: false, sound: () => () => undefined };

  function shown(part: ItemPart, t: number, type?: PokemonType): Frame {
    const animation = itemAnimation(part, 'itemUse', type);
    const { place } = new OwnScene(battleStage(), animation, options);
    return frameAt(animation.draw, t, place);
  }

  it('sound as they start and are brief', () => {
    for (const part of PARTS) {
      const { sounds, duration } = itemAnimation(part, 'berryBite');
      expect(sounds).toEqual([[0, 'berryBite']]);
      expect(duration).toBeLessThan(2);
    }
  });

  it('take the colour of the type, and gold without one', () => {
    expect(TYPES).toHaveLength(18);
    const colours = TYPES.map((type) => shown('break', 0.3, type).front.gl[0][5]);
    expect(new Set(colours).size).toBe(18);
    expect(shown('break', 0.3).front.gl[0][5]).toBe('oro');
    expect(shown('boost', 0.5, 'fire').front.gl[0][5]).toBe('lucha');
  });

  it('put rings and gems, a shield or its pieces on who holds it', () => {
    const boost = shown('boost', 0.6);
    expect(boost.front.ln).toHaveLength(2);
    expect(boost.front.gl).toHaveLength(10);
    const protect = shown('protect', 0.6);
    expect(protect.front.gl.map(([figure]) => figure)).toEqual(['hexa']);
    expect(protect.front.ln).toHaveLength(4);
    const burst = shown('break', 0.2);
    expect(burst.front.star).toHaveLength(1);
    expect(burst.front.gl).toHaveLength(12);
    for (const { A, D, front } of [boost, protect, burst]) {
      for (const [, x] of front.gl) {
        expect(Math.abs(x - A.x)).toBeLessThan(Math.abs(x - D.x));
      }
    }
  });

  it('put green crosses or orange arrows around it, with a second sound', () => {
    for (const [part, figure, colour, sound] of [
      ['heal', 'mas', 'cura', 'healing'],
      ['raise', 'flecha', 'lucha', 'statRise'],
    ] as const) {
      const { A, D, front } = shown(part, 0.7);
      expect(front.gl.length).toBeGreaterThan(2);
      expect(new Set(front.gl.map(([drawn]) => drawn))).toEqual(new Set([figure]));
      expect(front.gl[0][5]).toBe(colour);
      for (const [, x] of front.gl) {
        expect(Math.abs(x - A.x)).toBeLessThan(Math.abs(x - D.x));
      }
      const { sounds } = itemAnimation(part, 'berryBite', null, sound);
      expect(sounds).toEqual([
        [0, 'berryBite'],
        [EFFECT_AT, sound],
      ]);
      expect(shown(part, 0).front.gl).toEqual([]);
    }
  });

  it.each(PARTS)('leaves the scene as it was after %s, from either side', (part) => {
    // GSAP's clock is moved by hand
    gsap.ticker.remove(gsap.updateRoot);
    for (const attackerIsRival of [false, true]) {
      const stage = battleStage({ attackerIsRival });
      const before = stage.root.outerHTML;
      new OwnScene(stage, itemAnimation(part, 'itemUse'), options).play();
      expect(stage.root.querySelector('.own-front')).not.toBeNull();
      for (let frame = 0; frame < 60; frame++) {
        gsap.ticker.time += 1 / 30;
        gsap.updateRoot(gsap.ticker.time);
      }
      expect(stage.root.outerHTML.replaceAll(' style=""', '')).toBe(before);
      stage.root.remove();
    }
    gsap.ticker.add(gsap.updateRoot);
  });
});
