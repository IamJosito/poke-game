import { NgOptimizedImage, NgTemplateOutlet } from '@angular/common';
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
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { TrainerStore } from '../store/trainer.store';
import { findCardStyle } from './catalog/catalog';
import { CharacterPickerComponent } from './CharacterPicker/character-picker';
import { MEDAL_COUNT } from './TrainerCard/designs/card-design';
import { ClassicCardComponent } from './TrainerCard/designs/classic-card';
import { CollectorCardComponent } from './TrainerCard/designs/collector-card';
import { HologramCardComponent } from './TrainerCard/designs/hologram-card';
import { JournalCardComponent } from './TrainerCard/designs/journal-card';
import { LeaguePassCardComponent } from './TrainerCard/designs/league-pass-card';
import { PassportCardComponent } from './TrainerCard/designs/passport-card';
import { PixelCardComponent } from './TrainerCard/designs/pixel-card';
import { TrainerCardDataService } from './TrainerCard/trainer-card-data';

/** Places of the team on the screen, filled or not */
const TEAM_PLACES = 6;

/**
 * The trainer card as a page of its own, in the design worn, with the reputation, the team and the
 * medals next to it.
 */
@Component({
  selector: 'app-trainer-card-page',
  templateUrl: './trainer-card-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    NgOptimizedImage,
    NgTemplateOutlet,
    RouterLink,
    ScreenComponent,
    PgIconComponent,
    CharacterPickerComponent,
    ClassicCardComponent,
    JournalCardComponent,
    PassportCardComponent,
    PixelCardComponent,
    LeaguePassCardComponent,
    HologramCardComponent,
    CollectorCardComponent,
  ],
})
export class TrainerCardPageComponent {
  protected readonly trainerStore = inject(TrainerStore);
  private readonly cardData = inject(TrainerCardDataService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly data = this.cardData.data;
  protected readonly layout = computed(() => findCardStyle(this.trainerStore.cardStyleId()).layout);
  protected readonly team = computed(() =>
    Array.from({ length: TEAM_PLACES }, (_, index) => this.data().team[index] ?? null),
  );
  protected readonly medals = Array.from({ length: MEDAL_COUNT }, (_, index) => index + 1);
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
