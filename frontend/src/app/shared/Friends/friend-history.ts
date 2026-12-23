import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { TranslationKey } from '../../i18n/translations';
import { Friend } from '../../models/friend.model';
import { BattleHistory, FriendBattleMode } from '../../models/friend-battle.model';
import { FriendService } from '../../services/friend.service';
import { LanguageService } from '../../services/language.service';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';
import { FriendDialogComponent } from './Trades/friend-dialog';

const MODES: Record<FriendBattleMode, TranslationKey> = {
  normal: 'friends.normal',
  even: 'friends.even',
};

/** The battles against a friend: how many of each mode were won and the last ones */
@Component({
  selector: 'app-friend-history',
  template: `
    <app-friend-dialog
      [heading]="'friends.historyTitle' | translate: { name: friend().username }"
      [width]="560"
      closeLabel="common.close"
      (closed)="closed.emit()"
      data-testid="friend-history"
    >
      <div class="flex min-h-0 flex-col gap-3">
        <div class="grid shrink-0 grid-cols-3 gap-2.5">
          @for (cell of cells(); track cell.label) {
            <div class="pg-well text-center" style="padding: 10px 4px" data-total>
              <b class="block text-[28px] font-extrabold leading-[1.1] tabular-nums">{{
                cell.value
              }}</b>
              <span class="pg-mut text-[13px]">{{ cell.label | translate }}</span>
            </div>
          }
        </div>
        <div class="grid shrink-0 grid-cols-2 gap-2.5">
          @for (mode of modes(); track mode.label) {
            <div
              class="pg-well flex items-center justify-between"
              style="padding: 8px 12px"
              data-mode
            >
              <b>{{ mode.label | translate }}</b>
              <span class="tabular-nums">{{ mode.value }}</span>
            </div>
          }
        </div>
        <h3 class="shrink-0">{{ 'friends.latestBattles' | translate }}</h3>
        <!-- As tall with nothing in it, so the dialog never changes its size -->
        <div
          class="flex h-[316px] min-h-0 flex-col gap-2 overflow-auto max-md:shrink"
          tabindex="0"
          role="region"
          [attr.aria-label]="'friends.latestBattles' | translate"
          data-latest
        >
          @for (battle of rows(); track $index) {
            <div class="pg-li shrink-0" style="min-height: 0; height: 46px; padding: 0 12px">
              <span class="pg-mut w-12 shrink-0 whitespace-nowrap tabular-nums">{{
                battle.date
              }}</span>
              <b class="w-[72px] shrink-0">{{ battle.mode | translate }}</b>
              <span class="pg-mut min-w-0 flex-1 truncate text-right text-[13px]">
                @if (battle.gaveUp) {
                  {{ 'friends.forfeitOf' | translate: { name: friend().username } }}
                }
              </span>
              <span class="pg-tag shrink-0" [class]="battle.won ? 'pg-gr' : 'pg-rd'">{{
                (battle.won ? 'friends.victory' : 'friends.defeat') | translate
              }}</span>
            </div>
          } @empty {
            <div
              class="m-auto flex flex-col items-center gap-3 text-center"
              role="status"
              data-nothing
            >
              @if (failed()) {
                <p class="m-0">{{ 'friends.historyFailed' | translate }}</p>
                <button type="button" class="pg-btn pg-s" (click)="load()" data-retry>
                  {{ 'common.retry' | translate }}
                </button>
              } @else {
                <p class="pg-mut m-0">
                  {{ (history() ? 'friends.noBattles' : 'friends.historyLoading') | translate }}
                </p>
              }
            </div>
          }
        </div>
      </div>
    </app-friend-dialog>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FriendDialogComponent, TranslatePipe],
})
export class FriendHistoryComponent implements OnInit {
  private readonly service = inject(FriendService);
  private readonly language = inject(LanguageService);

  readonly friend = input.required<Friend>();
  readonly closed = output<void>();

  protected readonly history = signal<BattleHistory | null>(null);
  protected readonly failed = signal(false);

  protected readonly cells = computed((): { label: TranslationKey; value: string }[] => {
    const history = this.history();
    const fought = history ? history.wins + history.losses : 0;
    return [
      { label: 'friends.wins', value: `${history?.wins ?? '–'}` },
      { label: 'friends.losses', value: `${history?.losses ?? '–'}` },
      {
        label: 'friends.winRate',
        value: history && fought ? `${Math.round((history.wins / fought) * 100)} %` : '–',
      },
    ];
  });

  protected readonly modes = computed(() =>
    (['normal', 'even'] as const).map((mode) => {
      const { wins = '–', losses = '–' } = this.history()?.[mode] ?? {};
      return {
        label: MODES[mode],
        value: this.language.translate('friends.winsAndLosses', { wins, losses }),
      };
    }),
  );

  protected readonly rows = computed(() => {
    const format = new Intl.DateTimeFormat(this.language.language(), {
      day: 'numeric',
      month: 'short',
    });
    return (this.history()?.latest ?? []).map(({ mode, won, forfeit, endedAt }) => ({
      date: format.format(new Date(endedAt)),
      mode: MODES[mode],
      won,
      gaveUp: won && forfeit,
    }));
  });

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.failed.set(false);
    try {
      this.history.set(await firstValueFrom(this.service.battles(this.friend().id)));
    } catch {
      this.failed.set(true);
    }
  }
}
