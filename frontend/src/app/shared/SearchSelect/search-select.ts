import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/** Something to choose in a `SearchSelect` */
export type SelectOption = {
  id: string;
  /** Already translated; the search looks in it */
  label: string;
  /** What it does, under its name; only `SelectMenu` shows it */
  hint?: string;
};

/** Options shown at first, and added each time the list is scrolled to its end */
export const SELECT_PAGE = 20;

/** How close to the end of the list, in pixels, the next options are added */
const LOAD_MARGIN_PX = 48;

let nextId = 0;

/**
 * A field that is searched by typing in it, over a list of options that exist. The list opens
 * over the page, without moving the rest, and grows as it is scrolled (lazy loading).
 */
@Component({
  selector: 'app-search-select',
  templateUrl: './search-select.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  host: {
    class: 'relative block min-w-0',
    '[class.z-30]': 'open()',
    '(focusout)': 'onFocusOut($event)',
  },
})
export class SearchSelectComponent {
  readonly options = input.required<readonly SelectOption[]>();
  /** Already translated: names the field for screen readers */
  readonly label = input.required<string>();
  readonly placeholder = input('');
  /** Id of the chosen option */
  readonly value = input<string | null>(null);
  readonly selected = output<SelectOption>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly listId = `search-select-${nextId++}`;
  protected readonly open = signal(false);
  /** What was typed; null while the field shows the chosen option */
  protected readonly typed = signal<string | null>(null);
  protected readonly shown = signal(SELECT_PAGE);
  protected readonly active = signal(0);

  protected readonly chosen = computed(
    () => this.options().find((option) => option.id === this.value()) ?? null,
  );
  protected readonly text = computed(() => this.typed() ?? this.chosen()?.label ?? '');
  protected readonly matches = computed(() => {
    const search = (this.typed() ?? '').trim().toLowerCase();
    return search
      ? this.options().filter((option) => option.label.toLowerCase().includes(search))
      : this.options();
  });
  protected readonly visible = computed(() => this.matches().slice(0, this.shown()));

  protected show(): void {
    if (!this.open()) {
      this.open.set(true);
      this.shown.set(SELECT_PAGE);
      this.active.set(0);
    }
  }

  protected toggle(): void {
    if (this.open()) {
      this.close();
    } else {
      this.show();
      this.host.nativeElement.querySelector('input')?.focus();
    }
  }

  protected type(event: Event): void {
    this.typed.set((event.target as HTMLInputElement).value);
    this.shown.set(SELECT_PAGE);
    this.active.set(0);
    this.open.set(true);
  }

  protected pick(option: SelectOption): void {
    this.selected.emit(option);
    this.close();
  }

  protected onKeydown(event: KeyboardEvent): void {
    const count = this.visible().length;
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (!this.open()) {
          this.show();
          return;
        }
        this.active.set(Math.min(this.active() + 1, count - 1));
        if (this.active() >= count - 1) {
          this.loadMore();
        }
        return;
      case 'ArrowUp':
        event.preventDefault();
        this.active.set(Math.max(this.active() - 1, 0));
        return;
      case 'Enter': {
        const option = this.open() ? this.visible()[this.active()] : undefined;
        if (option) {
          event.preventDefault();
          this.pick(option);
        }
        return;
      }
      case 'Escape':
        if (this.open()) {
          event.preventDefault();
          this.close();
        }
        return;
    }
  }

  protected onScroll(event: Event): void {
    const list = event.target as HTMLElement;
    if (list.scrollTop + list.clientHeight >= list.scrollHeight - LOAD_MARGIN_PX) {
      this.loadMore();
    }
  }

  /** Leaving the field and its list closes it */
  protected onFocusOut(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if (!next || !this.host.nativeElement.contains(next)) {
      this.close();
    }
  }

  private loadMore(): void {
    if (this.shown() < this.matches().length) {
      this.shown.update((shown) => shown + SELECT_PAGE);
    }
  }

  private close(): void {
    this.open.set(false);
    this.typed.set(null);
  }
}
