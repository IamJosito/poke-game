/** What PokeAPI says about an item: its descriptions as [language, version group, text] */
export function itemResponse(...entries: [string, number, string][]) {
  return {
    flavor_text_entries: entries.map(([language, version, text]) => ({
      text,
      language: { name: language },
      version_group: { url: `https://pokeapi.co/api/v2/version-group/${version}/` },
    })),
  };
}
