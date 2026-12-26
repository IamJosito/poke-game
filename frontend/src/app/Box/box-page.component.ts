import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { BoxComponent } from './box.component';

/** The Box as a page of its own, with the way back next to its title */
@Component({
  selector: 'app-box-page',
  template: `
    <app-screen [heading]="'box.heading' | translate" backLink="/">
      <app-box />
    </app-screen>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ScreenComponent, TranslatePipe, BoxComponent],
})
export class BoxPageComponent {}
