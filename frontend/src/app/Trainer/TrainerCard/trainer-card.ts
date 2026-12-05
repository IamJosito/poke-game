import { DatePipe, DecimalPipe, NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { User } from '../../models/auth.model';
import { Pokemon } from '../../models/pokemon.model';
import { CardStyle, TrainerSprite } from '../../models/trainer.model';
import { LanguageService } from '../../services/language.service';
import { PokeBallComponent } from '../../shared/PokeBall/poke-ball';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { trainerSpriteName, trainerSpriteUrl } from '../../transformer/trainer.transformer';

export type CardFace = 'front' | 'medals' | 'pokemon';

const STARS = 5;
const MEDAL_SLOTS = 8;

/** The trainer card, with a face for the data, another for medals and another for Pokémon */
@Component({
  selector: 'app-trainer-card',
  templateUrl: './trainer-card.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, DatePipe, DecimalPipe, NgOptimizedImage, RouterLink, PokeBallComponent],
  host: { class: 'block' },
})
export class TrainerCardComponent {
  private readonly language = inject(LanguageService).language;

  readonly user = input.required<User>();
  readonly sprite = input.required<TrainerSprite>();
  readonly cardStyle = input.required<CardStyle>();
  readonly caught = input.required<Pokemon[]>();
  readonly face = input<CardFace>('front');

  // Nothing gives money, stars or medals yet: they arrive with the shop and the tasks
  protected readonly money = 0;
  protected readonly stars = Array.from({ length: STARS });
  protected readonly medals = Array.from({ length: MEDAL_SLOTS }, (_, index) => index + 1);

  protected readonly trainerId = computed(() => String(this.user().id).padStart(6, '0'));
  protected readonly dateFormat = computed(() =>
    this.language() === 'es' ? 'dd/MM/yyyy' : 'MM/dd/yyyy',
  );
  protected readonly spriteUrl = computed(() => trainerSpriteUrl(this.sprite().id));
  protected readonly spriteName = computed(() => trainerSpriteName(this.sprite().id));
}
