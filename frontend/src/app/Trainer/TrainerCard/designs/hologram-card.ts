import { NgOptimizedImage, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MedalComponent } from '../../../shared/Medal/medal';
import { TranslatePipe } from '../../../shared/TranslatePipe/translate.pipe';
import { CardDesign } from './card-design';
import { ReputationBarComponent } from '../../../shared/Reputation/reputation-bar';

/** Hologram: the trainer projected in cyan light, with the Pokédex as a ring */
@Component({
  selector: 'app-hologram-card',
  templateUrl: './hologram-card.html',
  styleUrl: './hologram-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MedalComponent,
    NgOptimizedImage,
    NgTemplateOutlet,
    TranslatePipe,
    ReputationBarComponent,
  ],
})
export class HologramCardComponent extends CardDesign {}
