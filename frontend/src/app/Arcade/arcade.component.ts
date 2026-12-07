import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, untracked } from '@angular/core';
import { Button } from 'primeng/button';
import { TranslationKey } from '../i18n/translations';
import { CircleCatchComponent } from '../Minigames/CircleCatch/circle-catch';
import { MemoryLightsComponent } from '../Minigames/MemoryLights/memory-lights';
import { ReflexCatchComponent } from '../Minigames/ReflexCatch/reflex-catch';
import { ENCOUNTER_MODE, Minigame, WildEncounter } from '../Minigames/wild-encounter';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { ArcadeStore } from '../store/arcade.store';
import { AuthStore } from '../store/auth.store';
import { PokemonStore } from '../store/pokemon.store';
import { DEFAULT_SPRITE_ID, trainerSpriteUrl } from '../transformer/trainer.transformer';
import { findSprite } from '../Trainer/catalog/catalog';

type ArcadeGame = {
  id: Minigame;
  nameKey: TranslationKey;
  descriptionKey: TranslationKey;
};

/**
 * Every minigame to play for fun, with any of the 151 Pokémon. Nothing played here is kept:
 * the Pokédex only grows with the story mode.
 */
@Component({
  selector: 'app-arcade',
  templateUrl: './arcade.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    NgTemplateOutlet,
    Button,
    ScreenComponent,
    CircleCatchComponent,
    MemoryLightsComponent,
    ReflexCatchComponent,
  ],
  providers: [WildEncounter, { provide: ENCOUNTER_MODE, useValue: 'arcade' }],
})
export class ArcadeComponent {
  protected readonly pokemonStore = inject(PokemonStore);
  protected readonly encounter = inject(WildEncounter);
  protected readonly arcadeStore = inject(ArcadeStore);
  protected readonly authStore = inject(AuthStore);
  protected readonly games: ArcadeGame[] = [
    { id: 'circle', nameKey: 'capture.title', descriptionKey: 'arcade.circleDescription' },
    { id: 'memory', nameKey: 'memory.title', descriptionKey: 'arcade.memoryDescription' },
    { id: 'reflex', nameKey: 'reflex.title', descriptionKey: 'arcade.reflexDescription' },
  ];

  constructor() {
    // The ranking is on the list of minigames: it is read again each time the list shows up
    effect(() => {
      if (!this.encounter.game()) {
        untracked(() => void this.arcadeStore.load());
      }
    });
  }

  /** The picture of a trainer, the default one when they never chose or the sprite is unknown */
  protected spriteUrl(id: string | null): string {
    return trainerSpriteUrl(findSprite(id ?? DEFAULT_SPRITE_ID).id);
  }
}
