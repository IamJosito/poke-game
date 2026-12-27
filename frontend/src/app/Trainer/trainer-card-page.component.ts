import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { pageDifficulty } from '../services/gym-difficulty';
import { GymDifficultyComponent } from '../shared/GymDifficulty/gym-difficulty';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { GymStore } from '../store/gym.store';
import { TrainerStore } from '../store/trainer.store';
import { findCardStyle } from './catalog/catalog';
import { CharacterPickerComponent } from './CharacterPicker/character-picker';
import { CardFaceComponent } from './TrainerCard/card-face';
import { TrainerCardDataService } from './TrainerCard/trainer-card-data';

/**
 * The trainer card as a page of its own, in the design worn, which tells everything about the
 * trainer. Its medals are those of the normal league or, with `?difficulty=hard`, of the hard one.
 */
@Component({
  selector: 'app-trainer-card-page',
  templateUrl: './trainer-card-page.component.html',
  styleUrl: './trainer-card-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    NgTemplateOutlet,
    RouterLink,
    ScreenComponent,
    PgIconComponent,
    CharacterPickerComponent,
    CardFaceComponent,
    GymDifficultyComponent,
  ],
})
export class TrainerCardPageComponent {
  protected readonly trainerStore = inject(TrainerStore);
  private readonly cardData = inject(TrainerCardDataService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly hardOpen = inject(GymStore).hardOpen;
  private readonly difficulty = pageDifficulty();
  protected readonly data = computed(() =>
    this.difficulty() === 'hard' ? this.cardData.hardData() : this.cardData.data(),
  );
  protected readonly layout = computed(() => findCardStyle(this.trainerStore.cardStyleId()).layout);
  protected readonly pickingCharacter = signal(false);

  constructor() {
    // Which designs have been bought, the money and the dates of the latest captures
    this.cardData.load();
    // A failure from the last time is old news
    this.trainerStore.dismissError();
  }

  protected openPicker(): void {
    this.trainerStore.dismissError();
    this.pickingCharacter.set(true);
  }

  protected closePicker(): void {
    this.trainerStore.dismissError();
    this.pickingCharacter.set(false);
    // The card cannot take the focus until the picker over it is gone
    afterNextRender(
      () =>
        this.host.nativeElement
          .querySelector<HTMLButtonElement>('[data-testid="change-character"]')
          ?.focus(),
      { injector: this.injector },
    );
  }
}
