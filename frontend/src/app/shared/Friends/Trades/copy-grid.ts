import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';
import { isLocked, PokemonCopy } from '../../../models/capture.model';
import { CaptureStore } from '../../../store/capture.store';
import { PgIconComponent } from '../../PgIcon/pg-icon';
import { SpriteListDirective, SpritePlaceDirective } from '../../SpriteList/sprite-list';
import { TranslatePipe } from '../../TranslatePipe/translate.pipe';
import { MiniSpriteComponent } from './mini-sprite';
import { SpeciesNames } from './trade-names';

/**
 * The Pokémon of the Boxes, to choose which one is sent to a friend. The locked ones, those that
 * work and those reserved already are there, but cannot be chosen. The team is not in it.
 */
@Component({
  selector: 'app-copy-grid',
  template: `
    @if (fill()) {
      <ng-container [ngTemplateOutlet]="legend" />
    }
    <div
      appSpriteList
      class="-mx-1 overflow-auto p-1"
      [class.fill]="fill()"
      [style.height.px]="height()"
      [style.opacity]="still() ? 0.6 : null"
      [attr.inert]="still() ? '' : null"
      data-testid="copy-grid"
    >
      @if (captures.copiesError(); as error) {
        <div class="flex h-full flex-col items-center justify-center gap-3 text-center">
          <p role="alert">{{ error | translate }}</p>
          <button type="button" class="pg-btn pg-s" (click)="captures.reloadCopies()">
            {{ 'common.retry' | translate }}
          </button>
        </div>
      } @else {
        <div class="grid gap-2.5" [class]="columns() === 3 ? 'grid-cols-3' : 'grid-cols-4'">
          @for (copy of copies(); track copy.id) {
            @let locked = isLocked(copy);
            <button
              appSpritePlace
              #place="spritePlace"
              type="button"
              class="pg-slot !px-0.5 !py-1 disabled:cursor-not-allowed"
              [class.pg-sel]="selected()?.id === copy.id"
              [style.height.px]="slotHeight()"
              [attr.aria-pressed]="selected()?.id === copy.id"
              [disabled]="locked || copy.working"
              (click)="selected.set(copy)"
              [attr.data-copy]="copy.id"
            >
              @if (locked || copy.working) {
                <span
                  class="pg-tl z-[1] flex h-5 w-5 items-center justify-center rounded-full text-white"
                  style="background: var(--tagd)"
                >
                  <app-pg-icon [name]="locked ? 'lock' : 'workshop'" [size]="12" />
                </span>
              }
              <span class="flex shrink-0 justify-center" [style.height.px]="spriteSize()">
                @if (place.near()) {
                  <app-mini-sprite
                    [pokemonId]="copy.pokemonId"
                    [shiny]="!!copy.shiny"
                    [size]="spriteSize()"
                    [style.opacity]="locked || copy.working ? 0.5 : null"
                  />
                }
              </span>
              <span class="max-w-full shrink-0 truncate">{{ names.of(copy.pokemonId) }}</span>
              <small class="whitespace-nowrap tabular-nums">{{
                locked
                  ? ('friends.locked' | translate)
                  : copy.atDaycare
                    ? ('friends.atDaycare' | translate)
                    : copy.working
                      ? ('friends.working' | translate)
                      : ('friends.level' | translate: { level: copy.level })
              }}</small>
              @if (copy.shiny) {
                <span class="pg-tr" aria-hidden="true">✦</span>
              }
            </button>
          }
        </div>
        @if (!copies().length) {
          <p class="pg-mut p-6 text-center" role="status">
            {{ (captures.copiesLoading() ? 'box.loading' : 'friends.emptyBox') | translate }}
          </p>
        }
      }
    </div>
    @if (!fill()) {
      <ng-container [ngTemplateOutlet]="legend" />
    }
    <ng-template #legend>
      <p class="pg-mut flex shrink-0 flex-wrap items-center gap-1.5 text-[13px]">
        <app-pg-icon name="lock" [size]="14" />{{ 'friends.locked' | translate }} ·
        <app-pg-icon name="workshop" [size]="14" />{{ 'friends.working' | translate }} ·
        {{ 'friends.cannotBeSent' | translate }}
      </p>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MiniSpriteComponent,
    NgTemplateOutlet,
    PgIconComponent,
    SpriteListDirective,
    SpritePlaceDirective,
    TranslatePipe,
  ],
  styles: `
    @media (min-width: 768px) {
      .fill {
        flex: 1;
        min-height: 0;
      }
    }
  `,
  host: { class: 'flex flex-col gap-2' },
})
export class CopyGridComponent {
  protected readonly captures = inject(CaptureStore);
  protected readonly names = inject(SpeciesNames);
  protected readonly isLocked = isLocked;

  /** In pixels; without it, as tall as what is in it */
  readonly height = input<number | null>(null);
  /** It takes the place left by the rest on wide screens, with the legend first */
  readonly fill = input(false);
  readonly columns = input<3 | 4>(4);
  /** It can be seen, but nothing can be chosen */
  readonly still = input(false);
  readonly slotHeight = input(84);
  readonly spriteSize = input(44);
  readonly selected = model<PokemonCopy | null>(null);

  protected readonly copies = computed(() =>
    this.captures.copies().filter((copy) => copy.teamSlot === null),
  );

  constructor() {
    this.captures.loadCopies();
  }
}
