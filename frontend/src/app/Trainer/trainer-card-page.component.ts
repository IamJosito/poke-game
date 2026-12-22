import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { TrainerCardComponent } from './TrainerCard/trainer-card';

/** The trainer card as a page of its own, with the way back next to its title */
@Component({
  selector: 'app-trainer-card-page',
  template: `
    <app-screen [heading]="'trainer.cardTitle' | translate" backLink="/">
      <app-trainer-card [page]="true" (closed)="leave()" />
    </app-screen>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ScreenComponent, TranslatePipe, TrainerCardComponent],
})
export class TrainerCardPageComponent {
  private readonly router = inject(Router);

  protected leave(): void {
    void this.router.navigateByUrl('/');
  }
}
