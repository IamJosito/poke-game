import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { PgIconComponent } from '../../../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../../../shared/TranslatePipe/translate.pipe';
import { CardDesign } from './card-design';

/**
 * Classic: the card of the app, with what it is given at its foot. The team, the medals and the
 * reputation are panels of the screen of the card, not of this design.
 */
@Component({
  selector: 'app-classic-card',
  templateUrl: './classic-card.html',
  styleUrl: './classic-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, PgIconComponent, TranslatePipe],
})
export class ClassicCardComponent extends CardDesign {}
