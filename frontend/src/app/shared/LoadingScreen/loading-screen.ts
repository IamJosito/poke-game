import { NgOptimizedImage } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { menuIconUrl } from '../../transformer/pokemon.transformer';
import { ScreenComponent } from '../Screen/screen.component';

export const PHRASE_INTERVAL_MS = 2500;

export const LOADING_PHRASES = [
  'Packing Poké Balls...',
  'Walking through the tall grass...',
  'Asking Professor Oak for the Pokédex...',
  'Waking up a Snorlax...',
  'Untangling Tangela’s vines...',
  'Healing the team at the Pokémon Center...',
  'Looking for the bicycle voucher...',
];

/** Bulbasaur, Charmander, Squirtle and Pikachu walk while the app loads */
const WALKER_IDS = [1, 4, 7, 25];

@Component({
  selector: 'app-loading-screen',
  templateUrl: './loading-screen.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, ScreenComponent],
  host: { class: 'block' },
})
export class LoadingScreenComponent {
  /** From 0 to 100 */
  readonly progress = input(0);

  protected readonly walkers = WALKER_IDS.map(menuIconUrl);
  private readonly phraseIndex = signal(0);
  protected readonly phrase = computed(() => LOADING_PHRASES[this.phraseIndex()]);

  constructor() {
    const destroyRef = inject(DestroyRef);
    // Only in the browser: a timer would keep the prerender waiting
    afterNextRender(() => {
      const timer = setInterval(
        () => this.phraseIndex.update((index) => (index + 1) % LOADING_PHRASES.length),
        PHRASE_INTERVAL_MS,
      );
      destroyRef.onDestroy(() => clearInterval(timer));
    });
  }
}
