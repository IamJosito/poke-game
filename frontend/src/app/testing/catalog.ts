import { loadCatalog, PokedexCatalog } from '../catalog/pokedex-catalog';
import { SPECIES_COUNT } from '../catalog/species';

/** The catalog with every generation, which no screen asks for */
export function loadWholeCatalog(): Promise<PokedexCatalog> {
  return loadCatalog(Array.from({ length: SPECIES_COUNT }, (_, index) => index + 1));
}
