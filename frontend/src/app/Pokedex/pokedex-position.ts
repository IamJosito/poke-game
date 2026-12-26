import { inject, Injectable } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';

/** The Pokédex and the details of its Pokémon */
const POKEDEX = /^\/pokedex(?![\w-])/;

/** Where the Pokédex was left, so coming back from the details of a Pokémon finds the same place */
@Injectable({ providedIn: 'root' })
export class PokedexPosition {
  /** Number of the generation on screen, or null for the National Pokédex */
  generation: number | null = null;
  selectedId: number | null = null;
  scrollTop = 0;
  /** Species whose sprite was already shown, which is there from the start on coming back */
  near: ReadonlySet<number> = new Set();

  constructor() {
    inject(Router)
      .events.pipe(takeUntilDestroyed())
      .subscribe((event) => {
        if (event instanceof NavigationEnd && !POKEDEX.test(event.urlAfterRedirects)) {
          this.leave();
        }
      });
  }

  /** The generation is not kept for the next visit, nor the place in it, which is no other one's */
  private leave(): void {
    if (this.generation !== null) {
      this.show(null);
    }
  }

  /** Another generation starts from the top */
  show(generation: number | null): void {
    this.generation = generation;
    this.selectedId = null;
    this.scrollTop = 0;
  }
}
