import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslatePipe } from '../../../shared/TranslatePipe/translate.pipe';
import { CardDesign } from './card-design';

/** Hologram: the trainer projected in cyan light, with the Pokédex as a ring */
@Component({
  selector: 'app-hologram-card',
  templateUrl: './hologram-card.html',
  styleUrl: './hologram-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, TranslatePipe],
})
export class HologramCardComponent extends CardDesign {}
