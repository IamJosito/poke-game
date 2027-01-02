import { NgOptimizedImage, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ReputationBarComponent } from '../../../shared/Reputation/reputation-bar';
import { PgIconComponent } from '../../../shared/PgIcon/pg-icon';
import { MedalComponent } from '../../../shared/Medal/medal';
import { TranslatePipe } from '../../../shared/TranslatePipe/translate.pipe';
import { CardDesign } from './card-design';

/**
 * Classic: the card in the style of the app. The iridescent one of the shiny token shop is this
 * same card with its own colours, a sheen that goes over it and four stars.
 */
@Component({
  selector: 'app-classic-card',
  templateUrl: './classic-card.html',
  styleUrl: './classic-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MedalComponent,
    NgOptimizedImage,
    NgTemplateOutlet,
    PgIconComponent,
    ReputationBarComponent,
    RouterLink,
    TranslatePipe,
  ],
})
export class ClassicCardComponent extends CardDesign {
  readonly iridescent = input(false);
  /**
   * The stars of the iridescent card, with their size and colour. The stylesheet pins each one, by
   * its name, to a corner or a margin where nothing is ever written or drawn.
   */
  protected readonly sceneStar = { at: 'scene', size: 16, color: '#7ef2ff' };
  protected readonly cardStars = [
    { at: 'right', size: 12, color: '#ff9fd8' },
    { at: 'corner', size: 16, color: '#b79bff' },
    { at: 'left', size: 14, color: '#ffe27a' },
  ];
}
