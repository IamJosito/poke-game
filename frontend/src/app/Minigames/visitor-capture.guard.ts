import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { FirstPokemonService } from '../services/first-pokemon.service';
import { SessionStorageService } from '../services/session-storage.service';

/**
 * Without an account Pokémon are caught with the minigames; with one, in the battles. Until there
 * are starters, an account with no Pokémon catches its first one here too (`FirstPokemonService`)
 */
export const visitorCaptureGuard: CanActivateFn = async () => {
  const session = inject(SessionStorageService);
  const first = inject(FirstPokemonService);
  const battles = inject(Router).parseUrl('/battles');
  return session.token() === null || (await first.whenKnown()) || battles;
};
