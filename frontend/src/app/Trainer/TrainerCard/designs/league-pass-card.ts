import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslatePipe } from '../../../shared/TranslatePipe/translate.pipe';
import { CardDesign } from './card-design';

/** League pass: a ticket for the league, with the trainer as the star of the season */
@Component({
  selector: 'app-league-pass-card',
  templateUrl: './league-pass-card.html',
  styleUrl: './league-pass-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, TranslatePipe],
})
export class LeaguePassCardComponent extends CardDesign {}
