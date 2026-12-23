import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  untracked,
  ViewEncapsulation,
} from '@angular/core';
import { HazardId, Hazards, TerrainId, WeatherId } from '../models/battle.model';
import { BattleAnimationsService } from '../shared/BattleAnimations/battle-animations.service';
import type { OwnField } from '../shared/BattleAnimations/own/own-field';
import { SoundService } from '../sound/sound.service';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import type { FieldView } from './battle-director';

const ICONS: Record<WeatherId | TerrainId, string> = {
  rain: 'M7 15a4 4 0 0 1 .5-8 5 5 0 0 1 9.5 1.5A3.5 3.5 0 0 1 17 15zM8 19l-1 2M12 19l-1 2M16 19l-1 2',
  heavyRain:
    'M7 13a4 4 0 0 1 .5-8 5 5 0 0 1 9.5 1.5A3.5 3.5 0 0 1 17 13zM8 16l-2 6M13 16l-2 6M18 16l-2 6',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19',
  extremeSun:
    'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 1v3M12 20v3M1 12h3M20 12h3M4 4l2 2M18 18l2 2M20 4l-2 2M6 18l-2 2',
  sandstorm: 'M3 8h12M7 12h14M3 16h10M18 8h1M17 16h2',
  snow: 'M12 2v20M3.5 7l17 10M20.5 7l-17 10',
  strongWinds: 'M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h7',
  electric: 'M13 2L4 14h6l-1 8 9-12h-6z',
  grassy: 'M20 4C10 4 4 10 4 18v2h2c10 0 14-6 14-16zM4 20L14 10',
  misty: 'M4 7h11M8 11h12M4 15h13M8 19h9',
  psychic: 'M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6zM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
};

const HAZARD_ICONS: Record<HazardId, string> = {
  spikes: 'M3 20l4-10 4 10zM13 20l4-14 4 14z',
  'toxic-spikes': 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11zM10 15h.01M14 15h.01',
  'stealth-rock': 'M5 20l-2-6 5-7 5 3 2 10zM15 20l1-9 4 2 1 7z',
};

/** The card of each hazard of a side, in the order they were set */
function cardsOf(hazards: Hazards | undefined) {
  return (Object.entries(hazards ?? {}) as [HazardId, number][]).map(([id, layers]) => ({
    id,
    layers,
    icon: HAZARD_ICONS[id],
    key: `battleHazard.${id}` as const,
  }));
}

/**
 * The weather and the terrain in the scene, which the own animations draw, each with its indicator
 * of the turns left, and a card for each hazard on either side. Without their file there is only the indicator, and a sound as they start
 */
@Component({
  selector: 'app-battle-field',
  templateUrl: './battle-field.html',
  styleUrl: './battle-field.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, TranslatePipe],
})
export class BattleFieldComponent {
  readonly weather = input<FieldView<WeatherId> | null>(null);
  readonly terrain = input<FieldView<TerrainId> | null>(null);

  /** The hazards on the side of the player and on that of the rival */
  readonly own = input<Hazards>();
  readonly rival = input<Hazards>();

  private readonly animations = inject(BattleAnimationsService);
  private readonly sound = inject(SoundService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** What draws them; nothing if it does not arrive, and undefined until it is known */
  private readonly drawing = signal<OwnField | null | undefined>(undefined);
  /** The ones whose start has been heard without an own animation */
  private readonly heard: (string | undefined)[] = [];

  constructor() {
    let gone = false;
    inject(DestroyRef).onDestroy(() => {
      gone = true;
      this.drawing()?.close();
    });
    effect(() => {
      const fields = [this.weather(), this.terrain()];
      const drawing = this.drawing();
      if (drawing) {
        untracked(() => {
          drawing.set('weather', fields[0]);
          drawing.set('terrain', fields[1]);
        });
      } else if (drawing === null) {
        fields.forEach((field, slot) => {
          if (field?.starting && this.heard[slot] !== field.id) {
            this.sound.play('whoosh');
          }
          this.heard[slot] = field?.id;
        });
      }
    });
    afterNextRender(() => {
      const scene = this.host.closest<HTMLElement>('[data-bt="scene"]') ?? this.host;
      void this.animations.openField(scene).then((field) => {
        if (!gone) {
          this.drawing.set(field);
        }
      });
    });
  }

  protected readonly ownHazards = computed(() => cardsOf(this.own()));
  protected readonly rivalHazards = computed(() => cardsOf(this.rival()));

  protected readonly indicators = computed(() =>
    [this.weather(), this.terrain()]
      .filter((field) => field !== null)
      .map((field) => ({
        ...field,
        icon: ICONS[field.id],
        key: `battleField.${field.id}` as const,
      })),
  );
}
