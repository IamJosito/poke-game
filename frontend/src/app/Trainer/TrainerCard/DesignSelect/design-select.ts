import { faChevronDown } from '@fortawesome/free-solid-svg-icons/faChevronDown';
import { IconComponent } from '../../../shared/Icon/icon';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { CardStyle } from '../../../models/trainer.model';
import { LanguageService } from '../../../services/language.service';
import { TranslatePipe } from '../../../shared/TranslatePipe/translate.pipe';

/** One design of the list and what the trainer can do with it */
export type DesignOption = {
  style: CardStyle;
  /** What it costs now */
  price: number;
  /** The one the trainer wears */
  inUse: boolean;
  /** On sale and not bought yet */
  locked: boolean;
};

let nextId = 0;

/**
 * List to choose the design of the card, drawn by the app instead of a native `select`: a
 * pill that opens the options under it. It follows the listbox pattern, so arrows, Home, End,
 * Enter, Space and Escape work from the keyboard.
 */
@Component({
  selector: 'app-design-select',
  templateUrl: './design-select.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, TranslatePipe],
  host: { '(document:pointerdown)': 'onOutside($event)' },
})
export class DesignSelectComponent {
  protected readonly icons = { open: faChevronDown };
  readonly options = input.required<DesignOption[]>();
  /** Id of the design on the card now, worn or previewed */
  readonly selected = input.required<string>();
  readonly picked = output<string>();

  protected readonly language = inject(LanguageService).language;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly listId = `design-list-${nextId++}`;
  protected readonly open = signal(false);
  /** Index of the option the keyboard is on */
  protected readonly active = signal(0);

  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly list = viewChild<ElementRef<HTMLUListElement>>('list');

  protected readonly current = computed(
    () => this.options().find(({ style }) => style.id === this.selected()) ?? this.options()[0],
  );

  protected optionId(index: number): string {
    return `${this.listId}-${index}`;
  }

  protected toggle(): void {
    if (this.open()) {
      this.close();
    } else {
      this.show();
    }
  }

  /** Opens the list on the chosen option, with the focus on it */
  protected show(): void {
    const index = this.options().findIndex(({ style }) => style.id === this.selected());
    this.active.set(Math.max(index, 0));
    this.open.set(true);
    afterNextRender(() => this.list()?.nativeElement.focus(), { injector: this.injector });
  }

  /** Closes the list; the focus goes back to the pill when it was inside */
  protected close(returnFocus = true): void {
    this.open.set(false);
    if (returnFocus) {
      this.trigger().nativeElement.focus();
    }
  }

  protected choose(index: number): void {
    const option = this.options()[index];
    if (option) {
      this.picked.emit(option.style.id);
    }
    this.close();
  }

  protected onTriggerKey(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.show();
    }
  }

  protected onListKey(event: KeyboardEvent): void {
    const last = this.options().length - 1;
    const moves: Record<string, () => number> = {
      ArrowDown: () => Math.min(this.active() + 1, last),
      ArrowUp: () => Math.max(this.active() - 1, 0),
      Home: () => 0,
      End: () => last,
    };
    const move = moves[event.key];
    if (move) {
      event.preventDefault();
      this.active.set(move());
      this.list()
        ?.nativeElement.querySelector(`#${this.optionId(this.active())}`)
        ?.scrollIntoView?.({ block: 'nearest' });
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.choose(this.active());
    } else if (event.key === 'Escape') {
      // Only the list closes, not the dialog of the card
      event.preventDefault();
      event.stopPropagation();
      this.close();
    } else if (event.key === 'Tab') {
      this.close(false);
    }
  }

  protected onOutside(event: Event): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) {
      this.close(false);
    }
  }
}
