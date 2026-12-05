import { CaptureContext } from './ball.model';
import { ballSpriteUrl, BALLS, DEFAULT_BALL } from './ball-catalog';

const PLAIN: CaptureContext = {
  pokemonId: 19,
  types: ['fire'],
  weightKilograms: 50,
  baseSpeed: 50,
  baseStatTotal: 600,
  femaleRatio: null,
  familyCaught: false,
  caughtCount: 0,
  throwNumber: 2,
  hour: 12,
};

/** Situations that make some ball stronger */
const SITUATIONS: Record<string, Partial<CaptureContext>> = {
  plain: {},
  firstThrow: { throwNumber: 1 },
  tenthThrow: { throwNumber: 10 },
  night: { hour: 22 },
  dawn: { hour: 5 },
  water: { types: ['water'] },
  bug: { types: ['bug'] },
  flying: { types: ['normal', 'flying'] },
  grass: { types: ['grass'] },
  weak: { baseStatTotal: 200 },
  fast: { baseSpeed: 130 },
  heavy: { weightKilograms: 120 },
  heavier: { weightKilograms: 210 },
  heaviest: { weightKilograms: 460 },
  family: { familyCaught: true },
  tenCaught: { caughtCount: 10 },
  fiftyCaught: { caughtCount: 50 },
  hundredCaught: { caughtCount: 100 },
  female: { femaleRatio: 1 },
  moonStone: { pokemonId: 35 },
  sleeper: { pokemonId: 143 },
  legendary: { pokemonId: 150 },
  ultraBeast: { pokemonId: 793 },
};

describe('ball catalog', () => {
  it('has every Poké Ball of PokeAPI', () => {
    const items = BALLS.map(({ id, name }) => `${id} ${name}`).sort(
      (a, b) => parseInt(a) - parseInt(b),
    );

    expect(items).toMatchSnapshot();
    expect(new Set(BALLS.map(({ name }) => name)).size).toBe(38);
    expect(DEFAULT_BALL.name).toBe('poke-ball');
    expect(ballSpriteUrl(DEFAULT_BALL)).toContain('/sprites/items/poke-ball.png');
  });

  it('gives each ball its own animation', () => {
    const animations = BALLS.map(({ animation }) => JSON.stringify(animation));

    expect(new Set(animations).size).toBe(BALLS.length);
  });

  it('changes the strength of each ball with the situation', () => {
    const powers = Object.fromEntries(
      BALLS.map((ball) => {
        const plain = ball.power(PLAIN);
        const changes = Object.entries(SITUATIONS)
          .map(([name, change]) => [name, ball.power({ ...PLAIN, ...change })] as const)
          .filter(([name, power]) => name === 'plain' || power !== plain)
          .map(([name, power]) => `${name}=${power}`);
        return [ball.name, changes.join(' ')];
      }),
    );

    expect(powers).toMatchSnapshot();
  });
});
