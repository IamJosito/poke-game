import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  output,
  viewChild,
} from '@angular/core';
import { MEDAL_COUNT } from '../services/medals';
import { MedalComponent } from '../shared/Medal/medal';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';

/** The eight medals are won: what comes after them. The league can be entered; the rest cannot be played yet */
@Component({
  selector: 'app-all-medals',
  templateUrl: './all-medals.html',
  styleUrl: './leaders.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MedalComponent, PgIconComponent, TranslatePipe],
})
export class AllMedalsComponent {
  readonly closed = output<void>();

  protected readonly medals = Array.from({ length: MEDAL_COUNT }, (_, index) => index + 1);
  protected readonly opened = [
    { id: 'league', scene: 'pg-liga', title: 'gyms.league', text: 'gyms.leagueText', soon: false },
    {
      id: 'hard',
      scene: 'pg-gimnasio',
      title: 'gyms.hardTitle',
      text: 'gyms.hardText',
      soon: true,
    },
    {
      id: 'tournament',
      scene: 'pg-torneo',
      title: 'battles.tournament',
      text: 'gyms.tournamentText',
      soon: true,
    },
  ] as const;

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    // `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  protected close(event?: Event): void {
    event?.preventDefault();
    this.closed.emit();
  }
}
