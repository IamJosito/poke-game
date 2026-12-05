import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, forkJoin, map, Observable, shareReplay, switchMap, throwError } from 'rxjs';
import {
  ApiAbility,
  ApiEvolutionChain,
  ApiPokemon,
  ApiPokemonSpecies,
} from '../models/pokeapi.model';
import { PokemonDetail } from '../models/pokemon-detail.model';
import { toPokemonDetail } from '../transformer/pokemon-detail.transformer';

export const POKEMON_URL = 'https://pokeapi.co/api/v2/pokemon';
export const SPECIES_URL = 'https://pokeapi.co/api/v2/pokemon-species';

/** Everything shown about one Pokémon, asked for only once per visit */
@Injectable({ providedIn: 'root' })
export class PokemonDetailService {
  private readonly http = inject(HttpClient);
  private readonly cache = new Map<number, Observable<PokemonDetail>>();

  detail(id: number): Observable<PokemonDetail> {
    let detail = this.cache.get(id);
    if (!detail) {
      detail = this.request(id).pipe(
        // A failure is not remembered, so it can be retried
        catchError((error: unknown) => {
          this.cache.delete(id);
          return throwError(() => error);
        }),
        shareReplay(1),
      );
      this.cache.set(id, detail);
    }
    return detail;
  }

  private request(id: number): Observable<PokemonDetail> {
    return forkJoin({
      pokemon: this.http.get<ApiPokemon>(`${POKEMON_URL}/${id}`),
      species: this.http.get<ApiPokemonSpecies>(`${SPECIES_URL}/${id}`),
    }).pipe(
      switchMap(({ pokemon, species }) =>
        forkJoin({
          evolution: this.http.get<ApiEvolutionChain>(species.evolution_chain.url),
          abilities: forkJoin(
            pokemon.abilities.map(({ ability }) => this.http.get<ApiAbility>(ability.url)),
          ),
        }).pipe(
          map(({ evolution, abilities }) =>
            toPokemonDetail(pokemon, species, evolution, abilities),
          ),
        ),
      ),
    );
  }
}
