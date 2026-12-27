import { NgOptimizedImage, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed } from '@angular/core';
import { MedalComponent } from '../../../shared/Medal/medal';
import { TranslatePipe } from '../../../shared/TranslatePipe/translate.pipe';
import { CardDesign } from './card-design';
import { ReputationBarComponent } from '../../../shared/Reputation/reputation-bar';

const MACHINE_LINE = 30;

/** Fills [text] with `<` up to the length of a line of the machine readable zone */
function machineLine(text: string): string {
  return text.slice(0, MACHINE_LINE).padEnd(MACHINE_LINE, '<');
}

/** Passport: the identity page on the left and the gym stamps and capture visas on the right */
@Component({
  selector: 'app-passport-card',
  templateUrl: './passport-card.html',
  styleUrl: './passport-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MedalComponent,
    NgOptimizedImage,
    NgTemplateOutlet,
    TranslatePipe,
    ReputationBarComponent,
  ],
})
export class PassportCardComponent extends CardDesign {
  /** The two lines at the foot of a passport, made of the data of the trainer */
  protected readonly machineLines = computed(() => {
    const { name, trainerId, caught } = this.data();
    const letters = name.toUpperCase().replace(/[^A-Z0-9]/g, '<');
    return [
      machineLine(`P<POK${letters}`),
      machineLine(`${trainerId}<1POK${String(caught).padStart(3, '0')}<<${this.medalsEarned()}MED`),
    ];
  });
}
