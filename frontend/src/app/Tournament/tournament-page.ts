import { effect, inject, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { Tournament } from '../models/tournament.model';
import { AuthStore } from '../store/auth.store';
import { TournamentStore } from '../store/tournament.store';

/**
 * Asks for the tournament on each visit and leads elsewhere when, as it is, this page has nothing to
 * show: `elsewhere` says where, or null to stay
 */
export function tournamentPage(elsewhere: (tournament: Tournament) => string | null): void {
  const authStore = inject(AuthStore);
  const store = inject(TournamentStore);
  const router = inject(Router);
  effect(() => {
    if (authStore.isLoggedIn()) {
      untracked(() => void store.load());
    }
  });
  effect(() => {
    const tournament = store.tournament();
    const page = tournament && elsewhere(tournament);
    if (page) {
      untracked(() => void router.navigateByUrl(page, { replaceUrl: true }));
    }
  });
}
