import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { TranslationKey } from '../../i18n/translations';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/**
 * Button that unfolds what is announced for future updates over what is below it: from its right
 * end in the title bar, or across the whole row it is in when `inline`, as in the menu of phones
 */
@Component({
  selector: 'app-upcoming-menu',
  templateUrl: './upcoming-menu.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  host: {
    class: 'relative block',
    // In the menu the panel is placed against the row, which is wider than the button
    '[class]': "inline() ? '!static' : ''",
    '(document:click)': 'onDocumentClick($event)',
    '(keydown.escape)': 'closeAndFocus()',
  },
})
export class UpcomingMenuComponent {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly toggle = viewChild.required<ElementRef<HTMLButtonElement>>('toggle');

  readonly inline = input(false);

  protected readonly open = signal(false);
  protected readonly minigames: { nameKey: TranslationKey; descriptionKey: TranslationKey }[] = [
    { nameKey: 'minigames.captureBarName', descriptionKey: 'minigames.captureBarDescription' },
    { nameKey: 'minigames.rangerName', descriptionKey: 'minigames.rangerDescription' },
  ];
  protected readonly news = (['pokemon', 'market', 'reputation', 'shiny'] as const).map((id) => ({
    id,
    nameKey: `news.${id}Name` as const,
    descriptionKey: `news.${id}Description` as const,
  }));

  protected onDocumentClick(event: Event): void {
    if (!this.element.nativeElement.contains(event.target as Node)) {
      this.open.set(false);
    }
  }

  protected closeAndFocus(): void {
    if (this.open()) {
      this.open.set(false);
      this.toggle().nativeElement.focus();
    }
  }
}
