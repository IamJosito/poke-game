import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PokeBallComponent } from '../../../shared/PokeBall/poke-ball';
import { TranslatePipe } from '../../../shared/TranslatePipe/translate.pipe';
import { CardDesign } from './card-design';

/** Classic: the trainer card of always, painted in the colours of the theme */
@Component({
  selector: 'app-classic-card',
  templateUrl: './classic-card.html',
  styleUrl: './classic-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, RouterLink, PokeBallComponent, TranslatePipe],
})
export class ClassicCardComponent extends CardDesign {}
