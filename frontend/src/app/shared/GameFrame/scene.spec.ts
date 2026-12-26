/// <reference types="node" />
import { existsSync, readFileSync } from 'node:fs';

describe('scenes of the zones', () => {
  it('are the eleven of the design, each one with its picture', () => {
    const styles = readFileSync('src/app/shared/GameFrame/_scene.scss', 'utf8');
    const zones = [...styles.match(/\$zones: \(([^)]*)\)/)![1].matchAll(/([a-z]+): ([a-z]+)/g)].map(
      ([, zone, picture]) => ({ zone, picture }),
    );

    expect(zones.map(({ zone }) => zone)).toEqual([
      'pradera',
      'bosque',
      'costa',
      'cueva',
      'ruinas',
      'nieve',
      'volcan',
      'dragon',
      'gimnasio',
      'torneo',
      'liga',
    ]);
    expect(zones.filter(({ picture }) => !existsSync(`public/assets/ui/${picture}.png`))).toEqual(
      [],
    );
  });
});
