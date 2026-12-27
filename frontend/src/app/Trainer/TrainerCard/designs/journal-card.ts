import { NgOptimizedImage, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MedalComponent } from '../../../shared/Medal/medal';
import { TranslatePipe } from '../../../shared/TranslatePipe/translate.pipe';
import { CardDesign } from './card-design';
import { ReputationBarComponent } from '../../../shared/Reputation/reputation-bar';

const RINGS = 13;

/** Adventure journal: a scrapbook with a polaroid of the trainer and gym stickers */
@Component({
  selector: 'app-journal-card',
  templateUrl: './journal-card.html',
  styleUrl: './journal-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MedalComponent,
    NgOptimizedImage,
    NgTemplateOutlet,
    TranslatePipe,
    ReputationBarComponent,
  ],
})
export class JournalCardComponent extends CardDesign {
  protected readonly rings = Array.from({ length: RINGS });
}
