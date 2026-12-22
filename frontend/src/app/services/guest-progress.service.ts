import { isPlatformBrowser } from '@angular/common';
import { inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { PokemonCopy } from '../models/capture.model';
import { asSoundStyleId, asThemeId, TrainerChanges } from '../models/trainer.model';
import { GuestWallet } from '../models/wallet.model';

export const GUEST_PROGRESS_KEY = 'pokegame.guest';

type GuestProgress = {
  copies: PokemonCopy[];
  trainer: TrainerChanges;
  /** The money earned so far, signed by the server */
  wallet: GuestWallet | null;
};

const EMPTY: GuestProgress = { copies: [], trainer: {}, wallet: null };

function isWallet(value: unknown): value is GuestWallet {
  const wallet = value as Partial<GuestWallet> | null;
  return (
    typeof wallet?.token === 'string' &&
    typeof wallet.pokedollars === 'number' &&
    typeof wallet.shinyTokens === 'number'
  );
}

function isCopy(value: unknown): value is PokemonCopy {
  const copy = value as Partial<PokemonCopy> | null;
  return (
    typeof copy?.id === 'number' &&
    typeof copy.pokemonId === 'number' &&
    typeof copy.capturedAt === 'string' &&
    // In the Boxes or in the team
    ((typeof copy.box === 'number' && typeof copy.slot === 'number') ||
      typeof copy.teamSlot === 'number') &&
    // Copies kept before they had stats, and the seal that moves them to an account, are dropped
    typeof copy.level === 'number' &&
    typeof copy.seal === 'string'
  );
}

/** A copy with no mark is neither protected nor shiny; one in the team is not in the Boxes */
function withProtection(copy: PokemonCopy): PokemonCopy {
  const inTeam = typeof copy.teamSlot === 'number';
  return {
    ...copy,
    protected: copy.protected === true,
    shiny: copy.shiny === true,
    box: inTeam ? null : copy.box,
    slot: inTeam ? null : copy.slot,
    teamSlot: inTeam ? copy.teamSlot : null,
    nickname: typeof copy.nickname === 'string' ? copy.nickname : null,
  };
}

/**
 * What a trainer without an account has done: their copies, how they look and their money, kept in
 * localStorage of this browser until they log in, which moves it to their account. On the
 * server there is no localStorage, so nothing is kept there.
 */
@Injectable({ providedIn: 'root' })
export class GuestProgressService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly progress = signal<GuestProgress>(this.read());

  readonly copies = () => this.progress().copies;
  readonly trainer = () => this.progress().trainer;
  readonly wallet = () => this.progress().wallet;

  setCopies(copies: PokemonCopy[]): void {
    this.write({ ...this.progress(), copies });
  }

  setTrainer(changes: TrainerChanges): void {
    this.write({ ...this.progress(), trainer: { ...this.progress().trainer, ...changes } });
  }

  clearCopies(): void {
    this.write({ ...this.progress(), copies: [] });
  }

  clearTrainer(): void {
    this.write({ ...this.progress(), trainer: {} });
  }

  setWallet(wallet: GuestWallet): void {
    this.write({ ...this.progress(), wallet });
  }

  clearWallet(): void {
    this.write({ ...this.progress(), wallet: null });
  }

  private write(progress: GuestProgress): void {
    this.progress.set(progress);
    if (!this.isBrowser) {
      return;
    }
    try {
      if (progress.copies.length || Object.keys(progress.trainer).length || progress.wallet) {
        localStorage.setItem(GUEST_PROGRESS_KEY, JSON.stringify(progress));
      } else {
        localStorage.removeItem(GUEST_PROGRESS_KEY);
      }
    } catch {
      // Storage is full or blocked: the progress lasts until the page closes
    }
  }

  private read(): GuestProgress {
    if (!this.isBrowser) {
      return EMPTY;
    }
    try {
      const stored = JSON.parse(localStorage.getItem(GUEST_PROGRESS_KEY) ?? 'null');
      const trainer: TrainerChanges = {};
      if (typeof stored?.trainer?.trainerSprite === 'string') {
        trainer.trainerSprite = stored.trainer.trainerSprite;
      }
      if (typeof stored?.trainer?.cardStyle === 'string') {
        trainer.cardStyle = stored.trainer.cardStyle;
      }
      if (stored?.trainer?.language === 'en' || stored?.trainer?.language === 'es') {
        trainer.language = stored.trainer.language;
      }
      const theme = asThemeId(stored?.trainer?.theme);
      if (theme) {
        trainer.theme = theme;
      }
      const soundStyle = asSoundStyleId(stored?.trainer?.soundStyle);
      if (soundStyle) {
        trainer.soundStyle = soundStyle;
      }
      return {
        copies: Array.isArray(stored?.copies)
          ? stored.copies.filter(isCopy).map(withProtection)
          : [],
        trainer,
        wallet: isWallet(stored?.wallet)
          ? {
              token: stored.wallet.token,
              pokedollars: stored.wallet.pokedollars,
              shinyTokens: stored.wallet.shinyTokens,
            }
          : null,
      };
    } catch {
      return EMPTY;
    }
  }
}
