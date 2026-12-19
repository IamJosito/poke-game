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

  it('throws every ball like the Poké Ball unless it has another effect', () => {
    expect(DEFAULT_THROW).toMatchObject({
      flight: 'arc',
      impact: 'flash',
      burst: 'fountain',
      trail: true,
    });
    // Each in its own colours, so the trail and the particles look like the ball
    for (const ball of BALLS) {
      expect(throwAnimation(ball)).toEqual({ ...DEFAULT_THROW, colors: ball.animation.colors });
    }
    expect(throwAnimation(BALLS[3]).colors).toEqual(['#8e44ad', '#e056fd']);
    expect(BALLS.find(({ name }) => name === 'master-ball')!.animation).toMatchObject({
      flight: 'corkscrew',
      impact: 'implosion',
    });
  });

  it('throws with the flight, impact and particles of the effect, in the colours of the ball', () => {
    const master = BALLS.find(({ name }) => name === 'master-ball')!;
    const thrown = throwAnimation(BALLS[1], master);

    expect(thrown).toMatchObject({ flight: 'corkscrew', impact: 'implosion', burst: 'spiral' });
    expect(thrown.colors).toEqual(BALLS[1].animation.colors);
    // The trail is the one of the effect, which the default throw always leaves
    expect(thrown.trail).toBe(master.animation.trail);
    expect(throwAnimation(master).trail).toBe(true);
  });
});
