import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslatePipe } from '../../../shared/TranslatePipe/translate.pipe';
import { CardDesign } from './card-design';

/** Collector: a rare card with a rainbow foil frame and the trainer over rays of light */
@Component({
  selector: 'app-collector-card',
  templateUrl: './collector-card.html',
  styleUrl: './collector-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, TranslatePipe],
})
export class CollectorCardComponent extends CardDesign {}
