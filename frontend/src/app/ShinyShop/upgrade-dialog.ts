import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { ShinyUpgrade } from '../models/shiny-shop.model';
import { LanguageService } from '../services/language.service';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { ShinyBuyResult } from '../store/shiny-shop.store';
import { tokensText, upgradeIcon, upgradeText } from './upgrade-texts';

/** Asks to buy an upgrade, and then tells it is got */
@Component({
  selector: 'app-upgrade-dialog',
  templateUrl: './upgrade-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PgIconComponent, TranslatePipe],
})
export class UpgradeDialogComponent {
  private readonly language = inject(LanguageService);

  readonly upgrade = input.required<ShinyUpgrade>();
  /** The tokens of the account now */
  readonly tokens = input.required<number>();
  readonly bought = input(false);
  readonly buying = input(false);
  /** Why the server did not sell it */
  readonly refusal = input<Exclude<ShinyBuyResult, 'bought'> | null>(null);
  readonly confirmed = output<void>();
  readonly closed = output<void>();

  protected readonly icon = computed(() => upgradeIcon(this.upgrade().id));
  protected readonly texts = computed(() => upgradeText(this.language, this.upgrade().id));
  protected readonly price = computed(() => tokensText(this.language, this.upgrade().price));
  protected readonly left = computed(() =>
    tokensText(this.language, Math.max(0, this.tokens() - this.upgrade().price)),
  );
  protected readonly canBuy = computed(
    () => this.upgrade().available && this.tokens() >= this.upgrade().price,
  );

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  protected refusalKey(reason: Exclude<ShinyBuyResult, 'bought'>) {
    return `shinyShop.${reason}` as const;
  }

  /** Escape: the parent removes the dialog */
  protected cancel(event: Event): void {
    event.preventDefault();
    this.closed.emit();
  }
}
