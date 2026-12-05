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
import { TranslationKey } from '../../i18n/translations';
import { menuIconUrl } from '../../transformer/pokemon.transformer';
import { ScreenComponent } from '../Screen/screen.component';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

export const PHRASE_INTERVAL_MS = 2500;

export const LOADING_PHRASES: TranslationKey[] = [
  'loading.pokeBalls',
  'loading.tallGrass',
  'loading.professorOak',
  'loading.snorlax',
  'loading.tangela',
  'loading.pokemonCenter',
  'loading.bikeVoucher',
];

/** Bulbasaur, Charmander, Squirtle and Pikachu walk while the app loads */
const WALKER_IDS = [1, 4, 7, 25];

@Component({
  selector: 'app-loading-screen',
  templateUrl: './loading-screen.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, NgOptimizedImage, ScreenComponent],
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
