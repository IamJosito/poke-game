import { DOCUMENT } from '@angular/common';
import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { asThemeId, DEFAULT_THEME_ID, ThemeId } from '../models/trainer.model';
import { GuestProgressService } from '../services/guest-progress.service';
import { SessionStorageService } from '../services/session-storage.service';

/**
 * Puts the theme of the app on the root element as `data-theme`, which picks the colours of the
 * styles. It is the one the trainer wears, kept with their account or, without one, in this
 * browser, so it follows a login and a change made on another device. A theme being tried in
 * the shop shows instead while it lasts, and is never saved.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly root = inject(DOCUMENT).documentElement;
  private readonly session = inject(SessionStorageService);
  private readonly guest = inject(GuestProgressService);
  private readonly trying = signal<ThemeId | null>(null);

  /** The theme the trainer wears; Kanto until they choose another */
  readonly worn = computed(
    (): ThemeId =>
      asThemeId(this.session.token() ? this.session.user()?.theme : this.guest.trainer().theme) ??
      DEFAULT_THEME_ID,
  );

  /** The theme on screen now: the one tried, or the one worn */
  readonly shown = computed(() => this.trying() ?? this.worn());

  constructor() {
    // Only an attribute: it works the same on the server, where there is no window
    effect(() => this.root.setAttribute('data-theme', this.shown()));
  }

  /** Shows [id] without saving it, until `stopTrying` */
  tryOn(id: ThemeId): void {
    this.trying.set(id);
  }

  stopTrying(): void {
    this.trying.set(null);
  }
}
