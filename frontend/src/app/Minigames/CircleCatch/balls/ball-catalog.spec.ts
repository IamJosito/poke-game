import { ballSpriteUrl, BALLS, DEFAULT_BALL, DEFAULT_THROW, throwAnimation } from './ball-catalog';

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

  it('throws every ball the same way for now, and keeps their own animations for later', () => {
    expect(DEFAULT_THROW).toMatchObject({ flight: 'arc', impact: 'flash', burst: 'fountain' });
    expect(new Set(BALLS.map(throwAnimation))).toEqual(new Set([DEFAULT_THROW]));
    expect(BALLS.find(({ name }) => name === 'master-ball')!.animation).toMatchObject({
      flight: 'corkscrew',
      impact: 'implosion',
    });
  });
});
