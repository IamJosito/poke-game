import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { CardLayout } from '../../models/trainer.model';
import { TrainerCardData } from './designs/card-design';
import { ClassicCardComponent } from './designs/classic-card';
import { CollectorCardComponent } from './designs/collector-card';
import { HologramCardComponent } from './designs/hologram-card';
import { JournalCardComponent } from './designs/journal-card';
import { LeaguePassCardComponent } from './designs/league-pass-card';
import { PassportCardComponent } from './designs/passport-card';
import { PixelCardComponent } from './designs/pixel-card';

/** A trainer card drawn by the design of [layout], in the place its parent gives it */
@Component({
  selector: 'app-card-face',
  templateUrl: './card-face.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ClassicCardComponent,
    CollectorCardComponent,
    HologramCardComponent,
    JournalCardComponent,
    LeaguePassCardComponent,
    PassportCardComponent,
    PixelCardComponent,
  ],
  host: { class: 'contents' },
})
export class CardFaceComponent {
  readonly layout = input.required<CardLayout>();
  readonly data = input.required<TrainerCardData>();
  /** The card of someone else: nothing in it can be pressed */
  readonly readOnly = input(false);
  /** The character was pressed: the picker opens */
  readonly changeCharacter = output<void>();
}
