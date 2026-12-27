import { NgOptimizedImage, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ReputationBarComponent } from '../../../shared/Reputation/reputation-bar';
import { PgIconComponent } from '../../../shared/PgIcon/pg-icon';
import { MedalComponent } from '../../../shared/Medal/medal';
import { TranslatePipe } from '../../../shared/TranslatePipe/translate.pipe';
import { CardDesign } from './card-design';

/** Classic: the card in the style of the app */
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
export class ClassicCardComponent extends CardDesign {}
