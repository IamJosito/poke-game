import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MiniSpriteComponent } from '../../shared/Friends/Trades/mini-sprite';
import { HeldItemIconComponent } from '../../shared/HeldItems/held-item-icon';
import { HeldItemNames } from '../../shared/HeldItems/held-item-names';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { CaptureStore } from '../../store/capture.store';

/** What each Pokémon of the team holds, beside the items of the bag on wide screens */
@Component({
  selector: 'app-bag-team',
  template: `
    <div class="flex items-center justify-between gap-2.5">
      <h2 class="m-0 text-[18px] font-bold leading-[1.15]">{{ 'heldItems.team' | translate }}</h2>
      <span class="pg-mut whitespace-nowrap text-[13px]">{{
        'heldItems.teamNote' | translate
      }}</span>
    </div>
    @for (copy of team(); track copy.id) {
      <a
        class="pg-li !h-[62px] shrink-0 !gap-2 !py-1"
        [routerLink]="['/box', copy.id]"
        [attr.data-member]="copy.id"
      >
        <app-mini-sprite [pokemonId]="copy.pokemonId" [shiny]="!!copy.shiny" [size]="42" />
        <span class="min-w-0 flex-1 leading-[1.25]">
          <b class="block truncate">{{ names.pokemon(copy) }}</b>
          <span class="pg-mut text-[13px] tabular-nums">{{
            'heldItems.level' | translate: { level: copy.level }
          }}</span>
        </span>
        @if (copy.heldItem; as held) {
          <b
            class="max-w-[42%] text-right text-[13px] leading-[1.1] [overflow-wrap:anywhere]"
            data-held
            >{{ names.item(held) }}</b
          >
          <app-held-item-icon [id]="held" [size]="34" />
        } @else {
          <span class="pg-mut whitespace-nowrap text-[13px]">{{
            'heldItems.none' | translate
          }}</span>
        }
      </a>
    } @empty {
      <p class="pg-mut m-0">{{ 'heldItems.emptyTeam' | translate }}</p>
    }
    <p class="pg-mut m-0 text-[13px]">{{ 'heldItems.noRepeat' | translate }}</p>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HeldItemIconComponent, MiniSpriteComponent, RouterLink, TranslatePipe],
  host: { class: 'pg-panel flex min-h-0 flex-col gap-2 overflow-y-auto' },
})
export class BagTeamComponent {
  private readonly captures = inject(CaptureStore);
  protected readonly names = inject(HeldItemNames);

  protected readonly team = computed(() =>
    this.captures.copies().filter(({ teamSlot }) => teamSlot !== null),
  );
}
