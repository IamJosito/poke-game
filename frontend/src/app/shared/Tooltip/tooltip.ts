import {
  ApplicationRef,
  ChangeDetectionStrategy,
  Component,
  ComponentRef,
  computed,
  createComponent,
  DestroyRef,
  Directive,
  ElementRef,
  EnvironmentInjector,
  inject,
  input,
  signal,
} from '@angular/core';
import { anchorOf, TooltipAnchor, tooltipPosition } from './tooltip-position';

/** Widest a tooltip grows, and the room it needs to open upwards */
const MAX_WIDTH = 200;
const HEIGHT = 60;

let nextId = 0;

/**
 * A short label in the look of the app, next to what it names: a white card with the ink border,
 * like the tooltips of the ball effects. It is fixed, so nothing around can clip it.
 */
@Component({
  selector: 'app-tooltip',
  template: `
    <p
      class="effect-pop rounded-xl border-[3px] border-dex-ink bg-white px-3 py-1 text-center text-xs font-bold text-dex-ink shadow-[0_8px_18px_rgba(15,35,75,0.45)]"
    >
      {{ text() }}
    </p>
    <span
      aria-hidden="true"
      class="absolute h-3 w-3 -translate-x-1/2 rotate-45 border-dex-ink bg-white"
      [class]="
        position().above
          ? '-bottom-1 border-b-[3px] border-r-[3px]'
          : '-top-1 border-l-[3px] border-t-[3px]'
      "
      [style.left.px]="position().arrow"
    ></span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'tooltip',
    class: 'pointer-events-none fixed z-[60] block',
    '[style.width.px]': 'width()',
    '[style.left.px]': 'position().left',
    '[style.top.px]': 'position().top',
    '[style.transform]': "position().above ? 'translateY(-100%)' : null",
  },
})
export class TooltipComponent {
  readonly text = input.required<string>();
  readonly anchor = input.required<TooltipAnchor>();

  /** About the width of the text, so a short one does not float in a wide card */
  protected readonly width = computed(() => Math.min(MAX_WIDTH, this.text().length * 7 + 32));
  protected readonly position = computed(() =>
    tooltipPosition(this.anchor(), this.width(), HEIGHT),
  );
}

/**
 * Shows `appTooltip` in a tooltip of the app while the pointer is over the element or it has the
 * focus, in place of the `title` of the browser. Screen readers get it as its description.
 */
@Directive({
  selector: '[appTooltip]',
  host: {
    '(mouseenter)': 'show()',
    '(focusin)': 'show()',
    '(mouseleave)': 'hide()',
    '(focusout)': 'hide()',
    '(keydown.escape)': 'hide()',
    '(window:scroll)': 'hide()',
    '[attr.aria-describedby]': 'shown() ? id : null',
  },
})
export class TooltipDirective {
  readonly appTooltip = input.required<string>();

  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly appRef = inject(ApplicationRef);
  private readonly injector = inject(EnvironmentInjector);
  protected readonly id = `app-tooltip-${nextId++}`;
  private tooltip: ComponentRef<TooltipComponent> | null = null;
  protected readonly shown = signal(false);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.hide());
  }

  protected show(): void {
    if (this.tooltip || !this.appTooltip()) {
      return;
    }
    // In the body, where no parent with a transform or a clip can move it
    const tooltip = createComponent(TooltipComponent, { environmentInjector: this.injector });
    tooltip.setInput('text', this.appTooltip());
    tooltip.setInput('anchor', anchorOf(this.element.nativeElement));
    tooltip.location.nativeElement.id = this.id;
    this.appRef.attachView(tooltip.hostView);
    document.body.appendChild(tooltip.location.nativeElement);
    this.tooltip = tooltip;
    this.shown.set(true);
  }

  protected hide(): void {
    if (this.tooltip) {
      this.appRef.detachView(this.tooltip.hostView);
      this.tooltip.destroy();
      this.tooltip = null;
      this.shown.set(false);
    }
  }
}
