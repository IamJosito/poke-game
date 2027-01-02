/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { THEMES } from '../Trainer/catalog/catalog';

describe('styles of the themes', () => {
  const styles = readFileSync('src/_pokegame.scss', 'utf8');

  // A preview inside a page wearing another theme would inherit its colours without its own block
  it('gives every theme a selector of its own, Kanto the one of the default colours', () => {
    const selectors = THEMES.map(
      ({ id }) => styles.match(new RegExp(`(?::root,\\s*)?\\[data-theme='${id}'\\](?= \\{)`))?.[0],
    );

    expect(selectors).toMatchSnapshot();
    expect(selectors).not.toContain(undefined);
    expect(selectors[0]).toMatch(/^:root,/);
  });
});
