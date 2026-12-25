import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { loadHeldItems } from '../catalog/held-items';
import { TranslationKey } from '../i18n/translations';
import { WonRare } from '../models/battle.model';
import { LanguageService } from '../services/language.service';
import { HeldItemNames } from '../shared/HeldItems/held-item-names';
import { RareChoiceComponent } from '../shared/HeldItems/rare-choice';
import { formatAmount } from '../shared/Reputation/format-amount';
import { ToastService } from '../shared/Toast/toast.service';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { BattleStore } from '../store/battle.store';
import { RareWonComponent } from './rare-won';

/**
 * The rare items of the battles at very hard, one dialog after another: the one just `won`, if any,
 * and those pending to choose. Closing the choice leaves it for another time.
 */
@Component({
  selector: 'app-battle-rares',
  template: `
    @if (!seen() && won(); as rare) {
      <app-rare-won [rare]="rare" (closed)="next()" (toBag)="openBag()" />
    } @else if (store.rare()?.choice; as choice) {
      <app-rare-choice
        kind="battle"
        [heading]="'battleRare.chooseTitle' | translate"
        [lead]="'battleRare.lead' | translate: { count: store.rare()!.progress.of }"
        [options]="choice.options"
        [money]="choice.money ?? null"
        [problem]="problem()"
        [busy]="store.choosing()"
        (chosen)="take($event)"
        (closed)="closed.emit()"
      />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RareChoiceComponent, RareWonComponent, TranslatePipe],
})
export class BattleRaresComponent {
  protected readonly store = inject(BattleStore);
  private readonly names = inject(HeldItemNames);
  private readonly language = inject(LanguageService);
  private readonly toasts = inject(ToastService);
  private readonly router = inject(Router);

  readonly won = input<WonRare>();
  /** There is nothing else to show */
  readonly closed = output<void>();

  protected readonly seen = signal(false);
  protected readonly problem = signal<TranslationKey | null>(null);
  private readonly pending = computed(() => !!this.store.rare()?.choice);

  constructor() {
    // Without the catalog they have neither name nor picture
    void loadHeldItems().catch(() => []);
  }

  protected next(): void {
    this.seen.set(true);
    if (!this.pending()) {
      this.closed.emit();
    }
  }

  protected openBag(): void {
    this.closed.emit();
    void this.router.navigate(['/bag'], { queryParams: { section: 'objects' } });
  }

  protected async take(itemId: string | null): Promise<void> {
    if (this.store.choosing()) {
      return;
    }
    this.problem.set(null);
    const outcome = await this.store.chooseRare(itemId);
    if (outcome.status === 'chosen') {
      const amount = formatAmount(outcome.money ?? 0, this.language.language());
      this.toasts.success(
        outcome.itemId && outcome.money === null
          ? this.language.translate('reputation.rareGiven', {
              item: this.names.item(outcome.itemId),
            })
          : this.language.translate('reputation.rarePaid', { amount }),
      );
    } else {
      this.problem.set(
        outcome.status === 'changed' ? 'reputation.rareChanged' : 'battleRare.failed',
      );
    }
    if (!this.pending()) {
      this.closed.emit();
    }
  }
}
