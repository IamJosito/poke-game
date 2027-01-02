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
  /** Where each star of the iridescent card is, in percent of it, its size and its colour */
  protected readonly sparkles = [
    { left: 30, top: 17, size: 18, color: '#7ef2ff' },
    { left: 58, top: 34, size: 12, color: '#ff9fd8' },
    { left: 93, top: 60, size: 22, color: '#b79bff' },
    { left: 8, top: 88, size: 14, color: '#ffe27a' },
  ];
}
