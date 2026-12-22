import { NgOptimizedImage } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { SoundStyleId } from '../../models/trainer.model';
import { LanguageService } from '../../services/language.service';
import { SegmentedControlComponent } from '../../shared/SegmentedControl/segmented-control';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { SoundSample, SoundService } from '../../sound/sound.service';
import { TrainerStore } from '../../store/trainer.store';
import { findSoundStyle, soundStyleTape } from '../../Trainer/catalog/catalog';
import type { CosmeticState } from '../shop.component';
import { AmountPipe } from '../../shared/AmountPipe/amount.pipe';

/** A sound pack as its card shows it */
export type SoundPack = {
  id: SoundStyleId;
  name: string;
  description: string;
  price: number;
  state: CosmeticState;
};

const SAMPLES: readonly SoundSample[] = ['menu', 'trainer', 'throw', 'sounds'];
/** Heights of the bars of the player, in pixels */
const BARS = [14, 26, 34, 20, 30, 12, 24, 34, 18, 28, 10, 22];

/**
 * The music of the shop: a player to listen to any pack, and a card for each one. What is being
 * listened to stops when this leaves the screen.
 */
@Component({
  selector: 'app-music-shelf',
  templateUrl: './music-shelf.html',
  styleUrl: './music-shelf.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, SegmentedControlComponent, NgOptimizedImage, AmountPipe],
  host: { class: 'flex flex-col gap-3' },
})
export class MusicShelfComponent {
  protected readonly sound = inject(SoundService);
  protected readonly trainer = inject(TrainerStore);
  private readonly language = inject(LanguageService);

  readonly packs = input.required<readonly SoundPack[]>();
  /** The button that adds a pack to the cart, takes it out or wears it */
  readonly pressed = output<SoundStyleId>();

  protected readonly bars = BARS;
  protected readonly tape = soundStyleTape;
  protected readonly sample = signal<SoundSample>('menu');
  protected readonly samples = computed(() =>
    SAMPLES.map((id) => ({ id, label: this.language.translate(`musicShop.${id}`) })),
  );
  protected readonly sampleName = computed(() =>
    this.language.translate(`musicShop.${this.sample()}`),
  );
  /** The pack of the player: the one listened to or, without one, the one worn */
  protected readonly current = computed(() => {
    const style = findSoundStyle(this.sound.listening()?.style ?? this.sound.style());
    return { id: style.id, name: style.name[this.language.language()] };
  });

  constructor() {
    this.trainer.dismissError();
    inject(DestroyRef).onDestroy(() => this.sound.stopListening());
  }

  protected choose(sample: string): void {
    this.sample.set(sample as SoundSample);
    this.sound.listen(this.current().id, this.sample());
  }

  protected toggle(id: SoundStyleId): void {
    if (this.sound.listening()?.style === id) {
      this.sound.stopListening();
    } else {
      this.sound.listen(id, this.sample());
    }
  }

  protected stateKey(state: CosmeticState) {
    const keys = { add: 'shop.add', inCart: 'shop.inCart', use: 'shop.use', inUse: 'shop.inUse' };
    return keys[state] as `shop.${'add' | 'inCart' | 'use' | 'inUse'}`;
  }

  protected stateAriaKey(state: CosmeticState) {
    const keys = {
      add: 'shop.addNamed',
      inCart: 'shop.remove',
      use: 'shop.useNamed',
      inUse: 'shop.useNamed',
    } as const;
    return keys[state];
  }
}
