import { DecimalPipe, NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { TranslationKey } from '../i18n/translations';
import { LanguageService } from '../services/language.service';
import { SessionStorageService } from '../services/session-storage.service';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { CaptureStore } from '../store/capture.store';
import { PokemonStore } from '../store/pokemon.store';
import { TrainerStore } from '../store/trainer.store';
import { trainerSpriteName, trainerSpriteUrl } from '../transformer/trainer.transformer';
import { CARD_STYLES, findCardStyle, findSprite, FREE_SPRITES } from './catalog/catalog';
import { CardFace, TrainerCardComponent } from './TrainerCard/trainer-card';

/** The trainer card of the logged in user, and what they can change about it */
@Component({
  selector: 'app-trainer',
  templateUrl: './trainer.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, DecimalPipe, NgOptimizedImage, ScreenComponent, TrainerCardComponent],
})
export class TrainerComponent {
  protected readonly trainerStore = inject(TrainerStore);
  private readonly captureStore = inject(CaptureStore);
  private readonly pokemonStore = inject(PokemonStore);
  protected readonly language = inject(LanguageService).language;
  protected readonly user = inject(SessionStorageService).user;

  protected readonly faces: { id: CardFace; labelKey: TranslationKey }[] = [
    { id: 'front', labelKey: 'trainer.front' },
    { id: 'medals', labelKey: 'trainer.medals' },
    { id: 'pokemon', labelKey: 'trainer.pokemon' },
  ];
  protected readonly face = signal<CardFace>('front');

  protected readonly sprite = computed(() => findSprite(this.trainerStore.spriteId()));
  protected readonly cardStyle = computed(() => findCardStyle(this.trainerStore.cardStyleId()));
  protected readonly caught = computed(() => {
    const ids = this.captureStore.capturedIds();
    return this.pokemonStore.pokemons().filter(({ id }) => ids.has(id));
  });

  protected readonly characters = FREE_SPRITES.map((sprite) => ({
    ...sprite,
    name: trainerSpriteName(sprite.id),
    url: trainerSpriteUrl(sprite.id),
  }));
  protected readonly cardStyles = CARD_STYLES;
}
