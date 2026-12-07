import { ChangeDetectionStrategy, Component, ElementRef, signal, viewChild } from '@angular/core';
import { BoxComponent } from '../../Box/box.component';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/** Button of the bottom bar that opens the Pokémon Box over whatever screen the trainer is on */
@Component({
  selector: 'app-box-button',
  templateUrl: './box-button.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, BoxComponent],
})
export class BoxButtonComponent {
  private readonly toggle = viewChild.required<ElementRef<HTMLButtonElement>>('toggle');

  protected readonly open = signal(false);

  protected close(): void {
    this.open.set(false);
    this.toggle().nativeElement.focus();
  }
}
