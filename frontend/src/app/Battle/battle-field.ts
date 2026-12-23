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
import { TerrainId, WeatherId } from '../models/battle.model';
import { BattleAnimationsService } from '../shared/BattleAnimations/battle-animations.service';
import type { OwnField } from '../shared/BattleAnimations/own/own-field';
import { SoundService } from '../sound/sound.service';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import type { FieldView } from './battle-director';

const FX_URL = 'assets/battle/fx/';

/** The backgrounds of Showdown; rain and the Electric Terrain are only drawn, as in the design */
const BACKGROUNDS: Partial<Record<WeatherId | TerrainId, string>> = {
  sun: 'weather-sunnyday.jpg',
  extremeSun: 'weather-sunnyday.jpg',
  heavyRain: 'weather-raindance.jpg',
  sandstorm: 'weather-sandstorm.png',
  snow: 'weather-hail.png',
  strongWinds: 'weather-strongwind.png',
  grassy: 'weather-grassyterrain.png',
  misty: 'weather-mistyterrain.png',
  psychic: 'weather-psychicterrain.png',
};

/** What falls or blows over the whole scene */
const OVERLAYS: Partial<Record<WeatherId, string>> = {
  rain: 'hb-rain',
  heavyRain: 'hb-rain heavy',
  sandstorm: 'hb-sand',
  snow: 'hb-snow',
  strongWinds: 'hb-wind',
};

const BOLT = 'M13 2L4 14h6l-1 8 9-12h-6z';
const GLINT = 'M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z';

/** The shape of what rises from the ground, or glints in the sun */
const PARTICLES: Partial<Record<WeatherId | TerrainId, string>> = {
  sun: GLINT,
  extremeSun: GLINT,
  electric: BOLT,
  grassy: 'M20 4C10 4 4 10 4 18v2h2c10 0 14-6 14-16z',
  misty: 'M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14z',
  psychic: 'M12 2l7 10-7 10-7-10z',
};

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
  electric: BOLT,
  grassy: 'M20 4C10 4 4 10 4 18v2h2c10 0 14-6 14-16zM4 20L14 10',
  misty: 'M4 7h11M8 11h12M4 15h13M8 19h9',
  psychic: 'M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6zM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
};

/** Where the particles are, over the ground, as a percentage of the scene, which has no fixed size on a phone */
const SPOTS = {
  desktop: { left: [3, 16, 30, 43, 57, 70, 83, 97], top: [61, 67, 74] },
  phone: { left: [5, 18, 31, 44, 57, 70, 82, 95], top: [66, 72, 79] },
};

/**
 * The weather and the terrain in the scene, which the own animations draw. The layers of the
 * template, with the pictures of Showdown, are only for when the file of those does not arrive. Each with its indicator of the turns left */
@Component({
  selector: 'app-battle-field',
  templateUrl: './battle-field.html',
  styleUrl: './battle-field.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
})
export class BattleFieldComponent {
  readonly weather = input<FieldView<WeatherId> | null>(null);
  readonly terrain = input<FieldView<TerrainId> | null>(null);
  readonly phone = input(false);

  private readonly animations = inject(BattleAnimationsService);
  private readonly sound = inject(SoundService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** What draws them; nothing if it does not arrive, and undefined until it is known */
  private readonly drawing = signal<OwnField | null | undefined>(undefined);
  protected readonly plain = computed(() => this.drawing() === null);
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

  private readonly spots = computed(() => {
    const { left, top } = SPOTS[this.phone() ? 'phone' : 'desktop'];
    return left.map((x, index) => ({
      left: x,
      top: top[index % top.length],
      delay: `${((index % 4) * 3) / 10}s`,
    }));
  });

  /** The terrain first, so the weather is seen over it */
  protected readonly layers = computed(() =>
    [this.terrain(), this.weather()]
      .filter((field) => field !== null)
      .map((field) => {
        const file = BACKGROUNDS[field.id];
        const shape = PARTICLES[field.id];
        return {
          ...field,
          background: file ? `url(${FX_URL}${file})` : null,
          overlay: OVERLAYS[field.id as WeatherId] ?? null,
          shape,
          spots: shape ? this.spots() : [],
        };
      }),
  );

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
