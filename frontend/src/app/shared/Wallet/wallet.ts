import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NO_MOTION } from '../reduced-motion';
import { Earnings } from '../../models/wallet.model';
import { LanguageService } from '../../services/language.service';
import { formatAmount } from '../Reputation/format-amount';
import { WalletStore } from '../../store/wallet.store';
import { TooltipDirective } from '../Tooltip/tooltip';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';
import { EarningsDialogComponent } from './EarningsDialog/earnings-dialog';
import { EarningsReceiptComponent } from './EarningsReceipt/earnings-receipt';

/** How long the breakdown of a capture stays in sight, unless the pointer is over it */
export const RECEIPT_MS = 6000;
import { countUp } from './count-up';
import { MoneyEffectsService } from './money-effects.service';

/**
 * The money of the trainer in the title bar, always in sight: pokédollars and shiny tokens. The
 * numbers count up or down to a new balance instead of jumping, and coins fly in when something
 * pays; with no motion the numbers just change. Pressing it tells how money is
 * earned.
 */
@Component({
  selector: 'app-wallet',
  templateUrl: './wallet.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, TooltipDirective, EarningsDialogComponent, EarningsReceiptComponent],
  host: { class: 'relative' },
})
export class WalletComponent {
  private readonly store = inject(WalletStore);
  private readonly effects = inject(MoneyEffectsService);
  private readonly noMotion = inject(NO_MOTION);
  private readonly language = inject(LanguageService);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);

  /** What is shown, which follows the balance */
  protected readonly pokedollars = signal(this.store.wallet().pokedollars);
  protected readonly shinyTokens = signal(this.store.wallet().shinyTokens);
  /** Read out by screen readers when something pays */
  protected readonly announcement = signal('');
  /** Whether the explanation of how money is earned is open */
  protected readonly open = signal(false);
  private readonly opener = viewChild.required<ElementRef<HTMLButtonElement>>('opener');
  /** The breakdown of the last capture paid, under the wallet for a while */
  protected readonly receipt = signal<Earnings | null>(null);
  private receiptTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    const stops: Array<() => void> = [];
    const stopAll = () => stops.splice(0).forEach((stop) => stop());

    /** What was on screen when a celebration took hold of the wallet */
    let base: { pokedollars: number; shinyTokens: number } | null = null;
    effect(() => {
      const { pokedollars, shinyTokens } = this.store.wallet();
      const share = this.effects.held();
      untracked(() => {
        stopAll();
        if (share === null) {
          base = null;
          this.follow(this.pokedollars, pokedollars, stops);
          this.follow(this.shinyTokens, shinyTokens, stops);
          return;
        }
        base ??= { pokedollars: this.pokedollars(), shinyTokens: this.shinyTokens() };
        const part = (from: number, to: number) => Math.round(from + (to - from) * share);
        this.follow(this.pokedollars, part(base.pokedollars, pokedollars), stops);
        this.follow(this.shinyTokens, part(base.shinyTokens, shinyTokens), stops);
      });
    });

    this.store.earned.pipe(takeUntilDestroyed()).subscribe((earned) => this.celebrate(earned));

    this.store.show();
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => this.effects.attach(this.element.nativeElement));
    destroyRef.onDestroy(() => {
      stopAll();
      this.holdReceipt();
      this.effects.detach(this.element.nativeElement);
    });
  }

  /** Keeps the breakdown in sight, while the pointer is over it */
  protected holdReceipt(): void {
    if (this.receiptTimer !== null) {
      clearTimeout(this.receiptTimer);
      this.receiptTimer = null;
    }
  }

  /** Hides the breakdown after a while */
  protected releaseReceipt(): void {
    this.holdReceipt();
    this.receiptTimer = setTimeout(() => this.closeReceipt(), RECEIPT_MS);
  }

  protected closeReceipt(): void {
    this.holdReceipt();
    this.receipt.set(null);
  }

  /** Back to the wallet, so the keyboard does not lose its place */
  protected close(): void {
    this.open.set(false);
    this.opener().nativeElement.focus();
  }

  protected format(value: number): string {
    return formatAmount(value, this.language.language());
  }

  private follow(
    shown: ReturnType<typeof signal<number>>,
    target: number,
    stops: Array<() => void>,
  ) {
    if (shown() === target) {
      return;
    }
    if (this.noMotion()) {
      shown.set(target);
      return;
    }
    stops.push(countUp(shown(), target, (value) => shown.set(value)));
  }

  private celebrate(earned: Earnings): void {
    const { pokedollars, shinyTokens } = earned;
    // A celebration brings its own coins and its own breakdown
    if (this.effects.held() === null) {
      this.effects.earn(pokedollars, shinyTokens);
      // Only a capture has a breakdown: the rest pays a single amount
      if (earned.rarity || earned.arcade) {
        this.receipt.set(earned);
        this.releaseReceipt();
      }
    }
    const parts = [];
    if (pokedollars > 0) {
      parts.push(
        this.language.translate('wallet.earnedPokedollars', { amount: this.format(pokedollars) }),
      );
    }
    if (shinyTokens > 0) {
      parts.push(this.language.translate('wallet.earnedShinyTokens', { amount: shinyTokens }));
    }
    this.announcement.set(parts.join(' '));
  }
}
