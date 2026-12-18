import { HttpTestingController } from '@angular/common/http/testing';
import { CaptureResult, Encounter, PokemonCopy } from '../models/capture.model';
import { ENCOUNTERS_URL } from '../services/capture.service';
import { settle } from './inventory';

/** The answer of `GET /api/captures` for a trainer with one copy of each Pokémon */
export function capturesOf(ids: readonly number[]): {
  captures: { pokemonId: number; quantity: number }[];
} {
  return { captures: ids.map((pokemonId) => ({ pokemonId, quantity: 1 })) };
}

/** One copy with every stat the server gives it; pass only what a test cares about */
export function copyOf(overrides: Partial<PokemonCopy> = {}): PokemonCopy {
  return {
    id: 1,
    pokemonId: 25,
    capturedAt: '2026-01-02T03:04:05Z',
    box: 1,
    slot: 0,
    teamSlot: null,
    protected: false,
    level: 5,
    experience: 0,
    experienceToNext: 100,
    nickname: null,
    nature: 'hardy',
    ability: 'static',
    gender: null,
    statPoints: { hp: 0, attack: 0, defense: 0, specialAttack: 0, specialDefense: 0, speed: 0 },
    freeStatPoints: 66,
    stats: {
      hp: 10,
      attack: 10,
      defense: 10,
      specialAttack: 10,
      specialDefense: 10,
      speed: 10,
      total: 60,
    },
    moves: [{ id: 'tackle', pp: 35 }],
    originalTrainer: null,
    fromAdmin: false,
    currentTrainer: null,
    ...overrides,
  };
}

/** The wild Pokémon the server made; pass only what a test cares about */
export function encounterOf(overrides: Partial<Encounter> = {}): Encounter {
  return {
    encounterId: 'encounter-1',
    pokemonId: 1,
    level: 5,
    shiny: false,
    rarity: 'common',
    types: ['grass'],
    ...overrides,
  };
}

/** Answers the request for a wild Pokémon of the story mode */
export async function flushEncounter(
  http: HttpTestingController,
  overrides: Partial<Encounter> = {},
): Promise<void> {
  await settle();
  http.expectOne(ENCOUNTERS_URL).flush(encounterOf(overrides));
  await settle();
}

/** What catching an encounter did, kept and paid; pass only what a test cares about */
export function captureResultOf(overrides: Partial<CaptureResult> = {}): CaptureResult {
  return {
    saved: true,
    copy: copyOf(),
    quantity: 1,
    earned: { pokedollars: 100, shinyTokens: 0, firstCaptureBonus: 0 },
    wallet: { pokedollars: 100, shinyTokens: 0 },
    ...overrides,
  };
}
