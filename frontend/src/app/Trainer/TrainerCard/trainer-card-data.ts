import { computed, inject, Injectable } from '@angular/core';
import { LanguageService } from '../../services/language.service';
import { SessionStorageService } from '../../services/session-storage.service';
import { CaptureStore } from '../../store/capture.store';
import { InventoryStore } from '../../store/inventory.store';
import { PokemonStore } from '../../store/pokemon.store';
import { ReputationStore } from '../../store/reputation.store';
import { TrainerStore } from '../../store/trainer.store';
import { WalletStore } from '../../store/wallet.store';
import { trainerSpriteName, trainerSpriteUrl } from '../../transformer/trainer.transformer';
import { findSprite } from '../catalog/catalog';
import { TeamMember, TrainerCardData } from './designs/card-design';

/** The species of the first generation, the ones the Pokédex counts */
const POKEDEX_SIZE = 151;
const TEAM_SIZE = 6;

/**
 * What the trainer card shows of the player, the same in the card and in the small copies of
 * the designs the shop draws.
 */
@Injectable({ providedIn: 'root' })
export class TrainerCardDataService {
  private readonly trainerStore = inject(TrainerStore);
  private readonly captureStore = inject(CaptureStore);
  private readonly inventory = inject(InventoryStore);
  private readonly pokemonStore = inject(PokemonStore);
  private readonly wallet = inject(WalletStore);
  private readonly reputation = inject(ReputationStore);
  private readonly languageService = inject(LanguageService);
  private readonly user = inject(SessionStorageService).user;

  private readonly caughtIds = this.captureStore.capturedIds;

  /** The species caught most recently, the latest first */
  private readonly team = computed((): TeamMember[] => {
    const pokemons = new Map(this.pokemonStore.pokemons().map((pokemon) => [pokemon.id, pokemon]));
    const latest = new Map<number, number>();
    for (const { pokemonId, capturedAt } of this.captureStore.copies()) {
      latest.set(pokemonId, Math.max(latest.get(pokemonId) ?? 0, Date.parse(capturedAt)));
    }
    // Until the copies arrive, the last ones in the Pokédex
    const ids = latest.size
      ? [...latest].sort((a, b) => b[1] - a[1]).map(([id]) => id)
      : [...this.caughtIds()].sort((a, b) => b - a);
    return ids
      .filter((id) => this.caughtIds().has(id) && pokemons.has(id))
      .slice(0, TEAM_SIZE)
      .map((id) => {
        const { displayName, spriteUrl } = pokemons.get(id)!;
        return { id, name: displayName, spriteUrl };
      });
  });

  readonly data = computed((): TrainerCardData => {
    const user = this.user();
    const sprite = findSprite(this.trainerStore.spriteId());
    return {
      name: user?.username ?? this.languageService.translate('nav.guest'),
      trainerId: String(user?.id ?? 0).padStart(6, '0'),
      money: this.wallet.wallet().pokedollars,
      caught: this.caughtIds().size,
      total: POKEDEX_SIZE,
      startedAt: user?.createdAt ? this.formatDate(user.createdAt) : null,
      sprite: {
        url: trainerSpriteUrl(sprite.id),
        name: trainerSpriteName(sprite.id),
        artist: sprite.artist,
      },
      team: this.team(),
      reputation: this.user() ? this.reputation.reputation() : null,
    };
  });

  /** Asks for what the card needs: what was bought, the money and the dates of the captures */
  load(): void {
    this.inventory.show();
    this.wallet.show();
    this.reputation.show();
    this.captureStore.loadCopies();
  }

  private formatDate(iso: string): string {
    const date = new Date(iso);
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    return this.languageService.language() === 'es'
      ? `${day}/${month}/${year}`
      : `${month}/${day}/${year}`;
  }
}
