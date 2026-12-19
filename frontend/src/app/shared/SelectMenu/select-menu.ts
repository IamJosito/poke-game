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
import { faChevronDown } from '@fortawesome/free-solid-svg-icons/faChevronDown';
import { IconComponent } from '../Icon/icon';
import { SelectOption } from '../SearchSelect/search-select';

let nextId = 0;

/**
 * A short list to choose from, drawn by the app instead of a native `select`: a pill that opens
 * the options under it, with nothing to type. It follows the listbox pattern, so arrows, Home,
 * End, Enter, Space and Escape work from the keyboard. For long lists, see `SearchSelect`.
 */
@Component({
  selector: 'app-select-menu',
  templateUrl: './select-menu.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { class: 'block min-w-0', '(document:pointerdown)': 'onOutside($event)' },
})
export class SelectMenuComponent {
  protected readonly icons = { open: faChevronDown };
  readonly options = input.required<readonly SelectOption[]>();
  /** Already translated: names the field for screen readers */
  readonly label = input.required<string>();
  /** Id of the chosen option */
  readonly value = input<string | null>(null);
  readonly selected = output<string>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly listId = `select-menu-${nextId++}`;
  protected readonly open = signal(false);
  /** Index of the option the keyboard is on */
  protected readonly active = signal(0);

  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly list = viewChild<ElementRef<HTMLUListElement>>('list');

  protected readonly current = computed(
    () => this.options().find((option) => option.id === this.value()) ?? null,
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
    const index = this.options().findIndex((option) => option.id === this.value());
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
      this.selected.emit(option.id);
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
      // Only the list closes, not a dialog around it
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
