import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { PokemonCopy } from '../models/capture.model';
import { asSoundStyleId, asThemeId, TrainerChanges } from '../models/trainer.model';
import { teamToBoxes } from './guest-box';

export const GUEST_PROGRESS_KEY = 'pokegame.guest';

type GuestProgress = {
  copies: PokemonCopy[];
  trainer: TrainerChanges;
  /** What tells their encounters from those of others on the server; null until the first one */
  guestId: string | null;
};

const EMPTY: GuestProgress = { copies: [], trainer: {}, guestId: null };

/**
 * What a visitor bought when they still could, as `theme:forest`. It is in the wallet the server
 * signed, which is no longer kept.
 */
function boughtIn(wallet: unknown): string[] {
  try {
    const [payload] = (wallet as { token: string }).token.split('.');
    const { cosmetics } = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
    return Array.isArray(cosmetics) ? cosmetics : [];
  } catch {
    return [];
  }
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
    // Copies kept before they had stats are dropped
    typeof copy.level === 'number'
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
 * What a trainer without an account has done: their copies and how they look, kept in localStorage
 * of this browser. Their copies are gone once they log in, and how they look goes to a new account.
 * On the server there is no localStorage, so nothing is kept there.
 */
@Injectable({ providedIn: 'root' })
export class GuestProgressService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly progress = signal<GuestProgress>(this.read());

  readonly copies = () => this.progress().copies;
  readonly trainer = () => this.progress().trainer;
  readonly guestId = () => this.progress().guestId;

  constructor() {
    if (this.isBrowser) {
      // Another tab logged in, or caught something: what this one knew would bring it back
      const follow = (event: StorageEvent) => {
        if (event.key === GUEST_PROGRESS_KEY) {
          this.progress.set(this.read());
        }
      };
      window.addEventListener('storage', follow);
      inject(DestroyRef).onDestroy(() => window.removeEventListener('storage', follow));
    }
  }

  setCopies(copies: PokemonCopy[]): void {
    this.write({ ...this.progress(), copies });
  }

  setTrainer(changes: TrainerChanges): void {
    this.write({ ...this.progress(), trainer: { ...this.progress().trainer, ...changes } });
  }

  /** Everything but how they look */
  clearCaught(): void {
    this.write({ ...this.progress(), copies: [], guestId: null });
  }

  clearTrainer(): void {
    this.write({ ...this.progress(), trainer: {} });
  }

  setGuestId(guestId: string): void {
    this.write({ ...this.progress(), guestId });
  }

  private write(progress: GuestProgress): void {
    this.progress.set(progress);
    if (!this.isBrowser) {
      return;
    }
    try {
      if (progress.copies.length || Object.keys(progress.trainer).length || progress.guestId) {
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
      // What was bought is gone with the money it cost, and an account would not take it
      const bought = boughtIn(stored?.wallet);
      if (bought.includes(`trainer-sprite:${trainer.trainerSprite}`)) {
        delete trainer.trainerSprite;
      }
      if (bought.includes(`card-style:${trainer.cardStyle}`)) {
        delete trainer.cardStyle;
      }
      if (bought.includes(`theme:${trainer.theme}`)) {
        delete trainer.theme;
      }
      if (bought.includes(`soundStyle:${trainer.soundStyle}`)) {
        delete trainer.soundStyle;
      }
      const copies: PokemonCopy[] = Array.isArray(stored?.copies)
        ? stored.copies.filter(isCopy).map(withProtection)
        : [];
      return {
        copies: teamToBoxes(copies),
        trainer,
        guestId: typeof stored?.guestId === 'string' ? stored.guestId : null,
      };
    } catch {
      return EMPTY;
    }
  }
}
