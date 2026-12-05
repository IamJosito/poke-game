import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { RELEASES } from './releases';

/** What is new in each version of the app, open to guests too */
@Component({
  selector: 'app-patch-notes',
  templateUrl: './patch-notes.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, ScreenComponent],
})
export class PatchNotesComponent {
  protected readonly releases = RELEASES;
}
