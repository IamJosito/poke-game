import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { loadCatalog, PokedexCatalog } from '../catalog/pokedex-catalog';
import { SPECIES_COUNT } from '../catalog/species';
import { FRIEND_TEAM_SIZE } from '../models/friend-team.model';
import { LanguageService } from '../services/language.service';
import { ConfirmDialogComponent } from '../shared/ConfirmDialog/confirm-dialog';
import { EmptyStateComponent } from '../shared/EmptyState/empty-state';
import { HeldItemIconComponent } from '../shared/HeldItems/held-item-icon';
import { HeldItemNames } from '../shared/HeldItems/held-item-names';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { ToastService } from '../shared/Toast/toast.service';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { SoundService } from '../sound/sound.service';
import { AuthStore } from '../store/auth.store';
import { FriendBattleStore } from '../store/friend-battle.store';
import { FriendTeamStore } from '../store/friend-team.store';
import { PokemonStore } from '../store/pokemon.store';
import { shinySpriteUrl, spriteUrl } from '../transformer/pokemon.transformer';
import { teamNames } from './team-draft';

/** The teams saved for the even battles against friends, at /friends/teams, and the places left */
@Component({
  selector: 'app-friend-teams-page',
  templateUrl: './friend-teams-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ConfirmDialogComponent,
    EmptyStateComponent,
    HeldItemIconComponent,
    NgOptimizedImage,
    PgIconComponent,
    RouterLink,
    ScreenComponent,
    TranslatePipe,
  ],
})
export class FriendTeamsPageComponent {
  protected readonly authStore = inject(AuthStore);
  protected readonly store = inject(FriendTeamStore);
  protected readonly speciesCount = SPECIES_COUNT;
  private readonly battles = inject(FriendBattleStore);
  private readonly router = inject(Router);
  private readonly pokemonStore = inject(PokemonStore);
  private readonly language = inject(LanguageService);
  private readonly toasts = inject(ToastService);
  private readonly sound = inject(SoundService);
  private readonly itemNames = inject(HeldItemNames);

  protected readonly size = FRIEND_TEAM_SIZE;
  private readonly catalog = signal<PokedexCatalog | null>(null);

  protected readonly teams = computed(() => {
    const catalog = this.catalog();
    const teams = this.store.teams();
    if (!catalog) {
      return [];
    }
    const species = new Map(this.pokemonStore.pokemons().map((pokemon) => [pokemon.id, pokemon]));
    const names = teamNames(
      teams.map(({ pokemon }) => pokemon[0].pokemonId),
      catalog,
      this.language,
    );
    return teams.map(({ id, pokemon }, index) => ({
      id,
      name: names[index],
      pokemon: pokemon.map(({ pokemonId, shiny, heldItem }) => {
        const name = species.get(pokemonId)?.displayName ?? '';
        const item = heldItem && this.itemNames.item(heldItem);
        return {
          pokemonId,
          name: item ? this.language.translate('teams.holding', { name, item }) : name,
          sprite: shiny ? shinySpriteUrl(pokemonId) : spriteUrl(pokemonId),
          heldItem,
        };
      }),
    }));
  });
  protected readonly loading = computed(
    () => this.store.status() === 'loading' || this.catalog() === null,
  );
  protected readonly vacant = computed(() =>
    Array.from({ length: Math.max(0, this.store.limit() - this.store.teams().length) }),
  );

  private readonly deletingId = signal<number | null>(null);
  protected readonly deleting = computed(
    () => this.teams().find(({ id }) => id === this.deletingId()) ?? null,
  );

  constructor() {
    void this.store.load();
    void loadCatalog().then((loaded) => this.catalog.set(loaded));
  }

  /** To the page where a challenge waits for its team, or to the start */
  protected back(): void {
    void this.router.navigateByUrl(this.battles.draft()?.from ?? '/');
  }

  protected askDelete(teamId: number): void {
    this.sound.play('open');
    this.deletingId.set(teamId);
  }

  protected cancelDelete(): void {
    this.deletingId.set(null);
  }

  protected async delete(teamId: number): Promise<void> {
    this.deletingId.set(null);
    if (await this.store.remove(teamId)) {
      this.sound.play('release');
    } else {
      this.toasts.error(this.language.translate('teams.deleteFailed'));
    }
  }
}
