import { computed, inject, Injectable } from '@angular/core';
import { SPECIES_COUNT } from '../../catalog/species';
import { FriendCard } from '../../models/friend.model';
import { GymDifficulty, HallOfFame } from '../../models/gym.model';
import { LanguageService } from '../../services/language.service';
import { SessionStorageService } from '../../services/session-storage.service';
import { CaptureStore } from '../../store/capture.store';
import { GymStore } from '../../store/gym.store';
import { InventoryStore } from '../../store/inventory.store';
import { PokemonStore } from '../../store/pokemon.store';
import { ReputationStore } from '../../store/reputation.store';
import { TrainerStore } from '../../store/trainer.store';
import { WalletStore } from '../../store/wallet.store';
import {
  DEFAULT_SPRITE_ID,
  trainerSpriteName,
  trainerSpriteUrl,
} from '../../transformer/trainer.transformer';
import { findSprite } from '../catalog/catalog';
import { TeamMember, TrainerCardData } from './designs/card-design';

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
  private readonly gyms = inject(GymStore);
  private readonly languageService = inject(LanguageService);
  private readonly user = inject(SessionStorageService).user;

  private readonly caughtIds = this.captureStore.capturedIds;

  private readonly pokemons = computed(
    () => new Map(this.pokemonStore.pokemons().map((pokemon) => [pokemon.id, pokemon])),
  );

  /** The species caught most recently, the latest first */
  private readonly team = computed((): TeamMember[] => {
    const latest = new Map<number, number>();
    for (const { pokemonId, capturedAt } of this.captureStore.copies()) {
      latest.set(pokemonId, Math.max(latest.get(pokemonId) ?? 0, Date.parse(capturedAt)));
    }
    // Until the copies arrive, the last ones in the Pokédex
    const ids = latest.size
      ? [...latest].sort((a, b) => b[1] - a[1]).map(([id]) => id)
      : [...this.caughtIds()].sort((a, b) => b - a);
    return this.members(ids.filter((id) => this.caughtIds().has(id)));
  });

  readonly data = computed((): TrainerCardData => {
    const user = this.user();
    return {
      name: user?.username ?? this.languageService.translate('nav.guest'),
      trainerId: String(user?.id ?? 0).padStart(6, '0'),
      money: this.wallet.wallet().pokedollars,
      caught: this.caughtIds().size,
      total: SPECIES_COUNT,
      startedAt: user?.createdAt ? this.formatDate(user.createdAt) : null,
      sprite: this.sprite(this.trainerStore.spriteId()),
      team: this.team(),
      medals: this.gyms.medals(),
      hall: this.hall(user?.hallOfFame),
      reputation: this.user() ? this.reputation.reputation() : null,
    };
  });

  /** The same with the medals and the Hall of Fame of the hard league */
  readonly hardData = computed((): TrainerCardData => ({
    ...this.data(),
    medals: this.gyms.hardMedals(),
    hall: this.hall(this.user()?.hardHallOfFame),
  }));

  /** Asks for what the card needs: what was bought, the money, the medals and the dates of the captures */
  load(): void {
    this.inventory.show();
    this.wallet.show();
    this.reputation.show();
    this.captureStore.loadCopies();
    void this.gyms.load();
  }

  /** What the card of a friend shows, with the medals of that league. Their team comes once the Pokémon are loaded */
  ofFriend(card: FriendCard, difficulty: GymDifficulty): TrainerCardData {
    const hard = difficulty === 'hard';
    return {
      name: card.username,
      trainerId: String(card.id).padStart(6, '0'),
      money: null,
      caught: card.caught,
      total: SPECIES_COUNT,
      startedAt: this.formatDate(card.createdAt),
      sprite: this.sprite(card.trainerSprite ?? DEFAULT_SPRITE_ID),
      team: this.members(card.team),
      medals: hard ? card.hardMedals : card.medals,
      hall: this.hall(hard ? card.hardHallOfFame : card.hallOfFame),
      reputation: card.reputation,
    };
  }

  /** The first [ids] that are known, as the card draws them */
  private members(ids: number[]): TeamMember[] {
    const pokemons = this.pokemons();
    return ids
      .filter((id) => pokemons.has(id))
      .slice(0, TEAM_SIZE)
      .map((id) => {
        const { displayName, spriteUrl } = pokemons.get(id)!;
        return { id, name: displayName, spriteUrl };
      });
  }

  private sprite(id: string): TrainerCardData['sprite'] {
    const { artist } = findSprite(id);
    return { url: trainerSpriteUrl(id), name: trainerSpriteName(id), artist };
  }

  private hall(entered: HallOfFame | undefined): string | null {
    if (!entered) {
      return null;
    }
    const date = this.formatDate(entered.firstAt);
    return entered.times > 1
      ? this.languageService.translate('trainer.hallTimes', { date, times: entered.times })
      : date;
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
