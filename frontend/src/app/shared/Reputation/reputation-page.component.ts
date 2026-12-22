import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ReputationStore } from '../../store/reputation.store';
import { ScreenComponent } from '../Screen/screen.component';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';
import { ReputationDialogComponent } from './ReputationDialog/reputation-dialog';

/** The reputation and its rewards as a page of its own, with the way back next to its title */
@Component({
  selector: 'app-reputation-page',
  template: `
    <app-screen [heading]="'reputation.title' | translate" backLink="/">
      @if (store.reputation(); as reputation) {
        <app-reputation-dialog [page]="true" [reputation]="reputation" (closed)="leave()" />
      }
    </app-screen>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ScreenComponent, TranslatePipe, ReputationDialogComponent],
})
export class ReputationPageComponent {
  protected readonly store = inject(ReputationStore);
  private readonly router = inject(Router);

  constructor() {
    this.store.show();
  }

  protected leave(): void {
    void this.router.navigateByUrl('/');
  }
}
