import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ballEffects } from '../../Minigames/CircleCatch/BallDialog/ball-effects';
import { ballSpriteUrl, BALLS } from '../../Minigames/CircleCatch/balls/ball-catalog';
import { BallDefinition } from '../../Minigames/CircleCatch/balls/ball.model';
import { TranslationKey } from '../../i18n/translations';
import { LanguageService } from '../../services/language.service';
import { SelectOption } from '../../shared/SearchSelect/search-select';
import { SelectMenuComponent } from '../../shared/SelectMenu/select-menu';
import { ThrowPreviewComponent } from '../../shared/ThrowPreview/throw-preview';
import { ToastService } from '../../shared/Toast/toast.service';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { EffectStore } from '../../store/effect.store';
import { WorkshopStore } from '../../store/workshop.store';
import {
  DEFAULT_EFFECT,
  DEFAULT_EFFECT_ID,
  EFFECTS,
  effectOf,
  ThrowEffect,
} from '../../Shop/effect-catalog';

/**
 * Where each type of Poké Ball with an unlocked recipe is given one of the throw effects bought in
 * the shop. Without a choice, every ball is thrown in the parabola of the Poké Ball.
 */
@Component({
  selector: 'app-throw-shelf',
  templateUrl: './throw-shelf.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    NgOptimizedImage,
    RouterLink,
    SelectMenuComponent,
    ThrowPreviewComponent,
  ],
  host: { class: 'flex min-h-0 min-w-0 flex-1 flex-col gap-2 md:flex-row' },
})
export class ThrowShelfComponent {
  private readonly workshop = inject(WorkshopStore);
  protected readonly effects = inject(EffectStore);
  private readonly languages = inject(LanguageService);
  private readonly toasts = inject(ToastService);

  protected readonly spriteUrl = ballSpriteUrl;
  protected readonly replay = signal(0);
  /** The ball whose throw the preview shows */
  private readonly previewed = signal<string | null>(null);

  /** The effects the account can use, the default one first */
  private readonly usable = computed((): ThrowEffect[] => {
    const owned = this.effects.owned();
    return [
      DEFAULT_EFFECT,
      ...EFFECTS.filter(({ id }) => id !== DEFAULT_EFFECT_ID && owned.has(id)),
    ];
  });

  /** One row for each ball whose recipe is unlocked */
  protected readonly rows = computed(() => {
    const unlocked = this.workshop.unlocked();
    const language = this.languages.language();
    return BALLS.filter(({ name }) => unlocked.has(name)).map((ball) => {
      const effect = effectOf(this.effects.effectIdFor(ball.name)) ?? DEFAULT_EFFECT;
      return {
        ball,
        name: ball.label[language],
        effect,
        options: this.usable().map((option) => this.optionOf(option)),
      };
    });
  });

  protected readonly shown = computed(
    () => this.rows().find(({ ball }) => ball.name === this.previewed()) ?? this.rows()[0] ?? null,
  );

  protected readonly detail = computed(() => {
    const shown = this.shown();
    if (!shown) {
      return null;
    }
    const [flight, impact, burst] = ballEffects(shown.effect.ball.animation).filter(
      ({ kind }) => kind !== 'trail',
    );
    const text = ({ nameKey }: { nameKey: TranslationKey }) => this.languages.translate(nameKey);
    return {
      title: this.optionOf(shown.effect).label,
      flight: text(flight),
      impact: text(impact),
      burst: text(burst),
    };
  });

  constructor() {
    this.effects.show();
  }

  protected preview(ball: BallDefinition): void {
    this.previewed.set(ball.name);
    this.replay.update((count) => count + 1);
  }

  protected async choose(ball: BallDefinition, effectId: string): Promise<void> {
    this.previewed.set(ball.name);
    const outcome = await this.effects.choose(ball.name, effectId);
    if (outcome === 'set') {
      this.replay.update((count) => count + 1);
    } else {
      this.toasts.error(this.languages.translate('effects.chooseFailed'));
    }
  }

  private optionOf(effect: ThrowEffect): SelectOption {
    if (effect.id === DEFAULT_EFFECT_ID) {
      return { id: effect.id, label: this.languages.translate('effects.byDefault') };
    }
    const style = ballEffects(effect.ball.animation)[0];
    return {
      id: effect.id,
      label: this.languages.translate('effects.optionOf', {
        ball: effect.ball.label[this.languages.language()],
        flight: this.languages.translate(style.nameKey),
      }),
    };
  }
}
