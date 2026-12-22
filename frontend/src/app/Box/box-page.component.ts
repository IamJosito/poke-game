import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { BoxComponent } from './box.component';

/** The Box as a page of its own, with the way back next to its title */
@Component({
  selector: 'app-box-page',
  template: `
    <app-screen [heading]="'box.heading' | translate" backLink="/">
      <app-box [page]="true" (closed)="leave()" />
    </app-screen>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ScreenComponent, TranslatePipe, BoxComponent],
})
export class BoxPageComponent {
  private readonly router = inject(Router);

  protected leave(): void {
    void this.router.navigateByUrl('/');
  }
}
