import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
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
import { pageRect } from '../page-zoom';

let nextId = 0;

/** Space kept between the list and the pill, and between the list and the edges of the window */
const GAP = 6;
const MARGIN = 8;
/** Roughly what an option takes, to tell whether the list fits under the pill */
const OPTION_HEIGHT = 40;
/** What the hint of an option adds */
const HINT_HEIGHT = 42;

/** Where the list is drawn, in window coordinates */
type Place = {
  left: number;
  width: number;
  top: number | null;
  bottom: number | null;
  maxHeight: number;
};

/**
 * A short list to choose from, drawn by the app instead of a native `select`: a pill that opens
 * the options under it, with nothing to type. It follows the listbox pattern, so arrows, Home,
 * End, Enter, Space and Escape work from the keyboard. For long lists, see `SearchSelect`.
 *
 * The list floats in the top layer, over everything, so opening it neither moves nor scrolls the
 * block the pill is in.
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
  /** The list is at least this wide, so the options are read whole; 0 makes it as wide as its pill */
  readonly minWidth = input(280);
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

  private height(): number {
    return this.options().reduce(
      (total, { hint }) => total + OPTION_HEIGHT + (hint ? HINT_HEIGHT : 0),
      0,
    );
  }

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

  /** Null while closed */
  protected readonly place = signal<Place | null>(null);
  /** The list is fixed to the window, so it follows the pill when something scrolls */
  private readonly follow = (): void => this.place.set(this.placeList());

  constructor() {
    inject(DestroyRef).onDestroy(() => this.unfollow());
  }

  /** Opens the list on the chosen option, with the focus on it */
  protected show(): void {
    const index = this.options().findIndex((option) => option.id === this.value());
    this.active.set(Math.max(index, 0));
    this.follow();
    this.open.set(true);
    window.addEventListener('scroll', this.follow, true);
    window.addEventListener('resize', this.follow);
    afterNextRender(
      () => {
        const list = this.list()?.nativeElement;
        list?.showPopover?.();
        list?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }

  /** Closes the list; the focus goes back to the pill when it was inside */
  protected close(returnFocus = true): void {
    this.open.set(false);
    this.unfollow();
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

  private unfollow(): void {
    window.removeEventListener('scroll', this.follow, true);
    window.removeEventListener('resize', this.follow);
  }

  /** Under the pill, or over it when there is more room there; always inside the window */
  private placeList(): Place {
    const pill = pageRect(this.trigger().nativeElement);
    const view = document.documentElement;
    const viewWidth = view.clientWidth || window.innerWidth;
    const viewHeight = view.clientHeight || window.innerHeight;
    const width = Math.min(Math.max(pill.width, this.minWidth()), viewWidth - 2 * MARGIN);
    const left = Math.max(MARGIN, Math.min(pill.left, viewWidth - MARGIN - width));
    const below = viewHeight - pill.bottom - GAP - MARGIN;
    const above = pill.top - GAP - MARGIN;
    const over = below < this.height() && above > below;
    return {
      left,
      width,
      top: over ? null : pill.bottom + GAP,
      bottom: over ? viewHeight - pill.top + GAP : null,
      maxHeight: Math.max(over ? above : below, 0),
    };
  }

  protected onOutside(event: Event): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) {
      this.close(false);
    }
  }
}
