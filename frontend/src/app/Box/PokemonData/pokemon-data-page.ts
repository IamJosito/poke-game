import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { PgIconComponent } from '../../shared/PgIcon/pg-icon';
import { ScreenComponent } from '../../shared/Screen/screen.component';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { CaptureStore } from '../../store/capture.store';
import { PokemonStore } from '../../store/pokemon.store';
import { BoxPosition } from '../box-position';
import { PokemonDataComponent } from './pokemon-data';

/** Screen with the data of one copy, at /box/:copyId */
@Component({
  selector: 'app-pokemon-data-page',
  template: `
    <app-screen [heading]="'pokemonData.title' | translate" backLink="/box">
      <!-- Alone in its block: nested in another one it would not go beside the title -->
      @if (trainable(); as copy) {
        <a
          screenTitle
          class="pg-btn max-md:!min-h-[34px] max-md:!px-3.5 max-md:!text-sm"
          routerLink="/training"
          [queryParams]="{ copy: copy.id }"
          data-testid="train"
        >
          <app-pg-icon name="training" [size]="18" />
          {{ 'training.train' | translate }}
        </a>
      }
      <div class="h-full overflow-y-auto p-3 md:px-6 md:pb-5 md:pt-3.5">
        @if (error(); as message) {
          <div class="pg-panel mx-auto flex w-fit flex-col items-center gap-3 p-6 text-center">
            <p class="m-0 font-bold" role="alert">{{ message | translate }}</p>
            <button type="button" class="pg-btn pg-s" (click)="retry()" data-retry>
              {{ 'common.retry' | translate }}
            </button>
          </div>
        } @else if (shown(); as data) {
          <app-pokemon-data [copy]="data.copy" [pokemon]="data.pokemon" />
        } @else {
          <p class="pg-panel mx-auto w-fit text-xl font-bold" role="status">
            {{ 'box.loading' | translate }}
          </p>
        }
      </div>
    </app-screen>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, RouterLink, PgIconComponent, ScreenComponent, PokemonDataComponent],
})
export class PokemonDataPageComponent {
  private readonly router = inject(Router);
  private readonly captureStore = inject(CaptureStore);
  private readonly pokemonStore = inject(PokemonStore);

  private readonly params = toSignal(inject(ActivatedRoute).paramMap);

  protected readonly shown = computed(() => {
    const id = Number(this.params()?.get('copyId'));
    const copy = this.captureStore.copies().find((other) => other.id === id);
    const pokemon = this.pokemonStore.pokemons().find(({ id }) => id === copy?.pokemonId);
    return copy && pokemon ? { copy, pokemon } : null;
  });

  protected readonly trainable = computed(() => {
    const copy = this.shown()?.copy;
    return copy?.reserved ? null : copy;
  });

  protected readonly error = computed(
    () => this.pokemonStore.error() ?? this.captureStore.copiesError(),
  );

  constructor() {
    this.captureStore.loadCopies();
    const position = inject(BoxPosition);
    effect(() => {
      const shown = this.shown();
      if (shown) {
        // Back in the Box, it is on the one of this copy
        position.box = shown.copy.box ?? position.box;
      } else if (
        !this.error() &&
        !this.pokemonStore.loading() &&
        !this.captureStore.copiesLoading()
      ) {
        // There is no such copy
        void this.router.navigate(['/box'], { replaceUrl: true });
      }
    });
  }

  protected retry(): void {
    if (this.pokemonStore.error()) {
      this.pokemonStore.reload();
    } else {
      this.captureStore.reloadCopies();
    }
  }
}
