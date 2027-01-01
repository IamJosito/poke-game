import es from '../i18n/es.json';

describe('the title of an upgrade once got', () => {
  it.each([
    ['shiny-charm', '¡Amuleto Iris conseguido!'],
    ['shiny-chain', '¡Cadena shiny conseguida!'],
    ['lasting-berries', '¡Bayas duraderas conseguidas!'],
    ['iridescent-style', '¡Tema y tarjeta iridiscentes conseguidos!'],
  ] as const)('agrees in Spanish with the name of %s', (id, title) => {
    expect(es.shinyUnlocked[id]).toBe(title);
  });

  it('is there for every upgrade, with its name', () => {
    const ids = Object.keys(es.shinyNames) as (keyof typeof es.shinyNames)[];

    expect(Object.keys(es.shinyUnlocked)).toEqual(ids);
    for (const id of ids) {
      expect(es.shinyUnlocked[id]).toMatch(
        new RegExp(`^¡${es.shinyNames[id]} conseguid(o|a|os|as)!$`),
      );
    }
  });
});
