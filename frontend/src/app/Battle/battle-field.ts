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
import {
  BarrierId,
  Barriers,
  HazardId,
  Hazards,
  RoomId,
  TerrainId,
  WeatherId,
} from '../models/battle.model';
import { BattleAnimationsService } from '../shared/BattleAnimations/battle-animations.service';
import type { FieldSlot, OwnField } from '../shared/BattleAnimations/own/own-field';
import { FIELD_SOUNDS } from '../sound/field-sounds';
import { SoundService } from '../sound/sound.service';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import type { FieldView } from './battle-director';

const ICONS: Record<WeatherId | TerrainId | RoomId, string> = {
  rain: 'M7 15a4 4 0 0 1 .5-8 5 5 0 0 1 9.5 1.5A3.5 3.5 0 0 1 17 15zM8 19l-1 2M12 19l-1 2M16 19l-1 2',
  heavyRain:
    'M7 13a4 4 0 0 1 .5-8 5 5 0 0 1 9.5 1.5A3.5 3.5 0 0 1 17 13zM8 16l-2 6M13 16l-2 6M18 16l-2 6',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19',
  extremeSun:
    'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 1v3M12 20v3M1 12h3M20 12h3M4 4l2 2M18 18l2 2M20 4l-2 2M6 18l-2 2',
  sandstorm: 'M3 8h12M7 12h14M3 16h10M18 8h1M17 16h2',
  snow: 'M12 2v20M3.5 7l17 10M20.5 7l-17 10',
  hail: 'M7 13a4 4 0 0 1 .5-8 5 5 0 0 1 9.5 1.5A3.5 3.5 0 0 1 17 13zM8 17h.01M12 19h.01M16 17h.01M10 22h.01M14 22h.01',
  strongWinds: 'M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h7',
  electric: 'M13 2L4 14h6l-1 8 9-12h-6z',
  grassy: 'M20 4C10 4 4 10 4 18v2h2c10 0 14-6 14-16zM4 20L14 10',
  misty: 'M4 7h11M8 11h12M4 15h13M8 19h9',
  psychic: 'M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6zM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  gravity: 'M12 3v11M7 10l5 5 5-5M4 20h16',
  'wonder-room': 'M4 4h16v16H4zM8 10h8M13 7l3 3M16 15H8M11 18l-3-3',
  'magic-room': 'M4 4h16v16H4zM12 7l1.5 3.5L17 12l-3.5 1.5L12 17l-1.5-3.5L7 12l3.5-1.5z',
  'trick-room': 'M4 4h16v16H4zM4 4l5 5M20 4l-5 5M4 20l5-5M20 20l-5-5M9 9h6v6H9z',
  'mud-sport': 'M3 19c2-3 4-3 6 0s4 3 6 0 4-3 6 0M13 3L8 10h4l-1 5M4 4l16 9',
  'water-sport': 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11zM4 4l16 16',
  'fairy-lock': 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3M12 15v2',
};

const BARRIER_ICONS: Record<BarrierId, string> = {
  reflect: 'M6 3h12v18H6zM6 9h12M6 15h12',
  'light-screen': 'M6 3h12v18H6zM10 3v18M14 3v18',
  safeguard: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z',
  mist: 'M4 8h12M8 12h12M4 16h12',
  tailwind: 'M3 8h11a3 3 0 1 0-3-3M3 13h15M3 18h10',
  'aurora-veil': 'M4 4c3 5-1 10 1 16M10 3c3 5-1 11 1 18M16 4c3 5-1 10 1 16',
  'lucky-chant':
    'M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-2.5-2.5A2.5 2.5 0 0 1 9 18zM19 16a2.5 2.5 0 1 1-2.5-2.5A2.5 2.5 0 0 1 19 16z',
};

const HAZARD_ICONS: Record<HazardId, string> = {
  spikes: 'M3 20l4-10 4 10zM13 20l4-14 4 14z',
  'toxic-spikes': 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11zM10 15h.01M14 15h.01',
  'stealth-rock': 'M5 20l-2-6 5-7 5 3 2 10zM15 20l1-9 4 2 1 7z',
  'sticky-web': 'M12 3v18M4 7l16 10M20 7L4 17M12 7l4 2.5v5L12 17l-4-2.5v-5z',
};

/** What is on one side of the field */
interface FieldSide {
  hazards?: Hazards;
  barriers?: Barriers;
}

/** The card of each barrier of a side, with the turns left once they are known */
function wallsOf({ barriers }: FieldSide = {}) {
  return (Object.entries(barriers ?? {}) as [BarrierId, number][]).map(([id, turns]) => ({
    id,
    turns,
    icon: BARRIER_ICONS[id],
    key: `battleBarrier.${id}` as const,
  }));
}

/** Whether a room is drawn, and not only told of */
const drawn = (id: RoomId): id is RoomId & FieldSlot => id in FIELD_SOUNDS;

/** The card of each hazard of a side, in the order they were set */
function cardsOf({ hazards }: FieldSide = {}) {
  return (Object.entries(hazards ?? {}) as [HazardId, number][]).map(([id, layers]) => ({
    id,
    layers,
    icon: HAZARD_ICONS[id],
    key: `battleHazard.${id}` as const,
  }));
}

/**
 * The weather, the terrain and the rooms in the scene, which the own animations draw, each with its
 * indicator of the turns left, and a card for each hazard and barrier on either side. Without their
 * file there is only the indicator, and a sound as they start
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

  readonly rooms = input<FieldView<RoomId>[]>([]);

  /** The side of the player and that of the rival */
  readonly own = input<FieldSide>();
  readonly rival = input<FieldSide>();

  private readonly animations = inject(BattleAnimationsService);
  private readonly sound = inject(SoundService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** What draws them; nothing if it does not arrive, and undefined until it is known */
  private readonly drawing = signal<OwnField | null | undefined>(undefined);
  /** The ones whose start has been heard without an own animation */
  private readonly heard: (string | undefined)[] = [];
  /** The rooms that are being drawn */
  private open: RoomId[] = [];

  constructor() {
    let gone = false;
    inject(DestroyRef).onDestroy(() => {
      gone = true;
      this.drawing()?.close();
    });
    effect(() => {
      const fields = [this.weather(), this.terrain()];
      const rooms = this.rooms();
      const drawing = this.drawing();
      if (drawing) {
        untracked(() => {
          drawing.set('weather', fields[0]);
          drawing.set('terrain', fields[1]);
          const open = rooms.filter(({ ending }) => !ending).map(({ id }) => id);
          this.open
            .filter((id) => drawn(id) && !open.includes(id))
            .forEach((id) => drawing.set(id as FieldSlot, null));
          this.open = open;
          for (const { id, starting } of rooms) {
            if (drawn(id) && this.open.includes(id)) {
              drawing.set(id, { id, starting });
            }
          }
        });
      } else if (drawing === null) {
        fields.forEach((field, slot) => {
          if (field?.starting && this.heard[slot] !== field.id) {
            this.sound.play('whoosh');
          }
          this.heard[slot] = field?.id;
        });
        for (const { id, starting } of rooms) {
          if (starting && !this.open.includes(id)) {
            this.sound.play('whoosh');
          }
        }
        this.open = rooms.map(({ id }) => id);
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
  protected readonly ownBarriers = computed(() => wallsOf(this.own()));
  protected readonly rivalBarriers = computed(() => wallsOf(this.rival()));

  protected readonly indicators = computed(() =>
    [
      ...[this.weather(), this.terrain()]
        .filter((field) => field !== null)
        .map((field) => ({ ...field, key: `battleField.${field.id}` as const })),
      ...this.rooms().map((room) => ({ ...room, key: `battleRoom.${room.id}` as const })),
    ].map((field) => ({ ...field, icon: ICONS[field.id] })),
  );
}
