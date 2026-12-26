import { NgOptimizedImage, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslatePipe } from '../../../shared/TranslatePipe/translate.pipe';
import { CardDesign } from './card-design';
import { ReputationBarComponent } from '../../../shared/Reputation/reputation-bar';

/** Retro pixel: the screen of an old handheld console, in amber and brown */
@Component({
  selector: 'app-pixel-card',
  templateUrl: './pixel-card.html',
  styleUrl: './pixel-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, NgTemplateOutlet, TranslatePipe, ReputationBarComponent],
})
export class PixelCardComponent extends CardDesign {}
