import { computed, inject, Injectable, signal } from '@angular/core';
import { loadSpeciesTypes, SpeciesTypes } from '../../../catalog/pokedex-catalog';
import { teamNames } from '../../../FriendTeams/team-draft';
import { FRIEND_TEAM_SIZE } from '../../../models/friend-team.model';
import { LanguageService } from '../../../services/language.service';
import { CaptureStore } from '../../../store/capture.store';
import { FriendTeamStore } from '../../../store/friend-team.store';

/** The teams there are to fight a friend with: that of the player and the saved ones, by name */
@Injectable({ providedIn: 'root' })
export class ChallengeTeams {
  private readonly captures = inject(CaptureStore);
  private readonly saved = inject(FriendTeamStore);
  private readonly language = inject(LanguageService);
  private readonly types = signal<SpeciesTypes | null>(null);

  readonly own = computed(() =>
    this.captures
      .copies()
      .filter(({ teamSlot }) => teamSlot !== null)
      .sort((one, other) => one.teamSlot! - other.teamSlot!),
  );

  readonly ownLoading = this.captures.copiesLoading;

  /** `null` until they are known */
  readonly even = computed(() => {
    const types = this.types();
    if (!types || this.saved.status() !== 'loaded') {
      return null;
    }
    const teams = this.saved.teams();
    const names = teamNames(
      teams.map(({ pokemon }) => pokemon[0].pokemonId),
      types,
      this.language,
    );
    return teams.map(({ id, pokemon }, index) => ({
      id,
      label: `${names[index]} (${pokemon.length}/${FRIEND_TEAM_SIZE})`,
      pokemon,
    }));
  });

  load(): void {
    this.captures.loadCopies();
    void this.saved.load();
    void loadSpeciesTypes().then((types) => this.types.set(types));
  }
}
