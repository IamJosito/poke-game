import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  OnInit,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ZoneId } from '../models/battle-zone.model';
import { BattleZoneService } from '../services/battle-zone.service';
import { MiniSpriteComponent } from '../shared/Friends/Trades/mini-sprite';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { SpriteListDirective, SpritePlaceDirective } from '../shared/SpriteList/sprite-list';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { PokemonStore } from '../store/pokemon.store';

/** Without accents, capitals, spaces nor signs, so "mr mime" finds "Mr. Mime" */
function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[^\p{Letter}\p{Number}]/gu, '')
    .toLowerCase();
}

/** The species the whistle calls in a zone, among those of the Pokédex that can come out there */
@Component({
  selector: 'app-whistle-dialog',
  templateUrl: './whistle-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MiniSpriteComponent,
    PgIconComponent,
    SpriteListDirective,
    SpritePlaceDirective,
    TranslatePipe,
  ],
})
export class WhistleDialogComponent implements OnInit {
  private readonly service = inject(BattleZoneService);
  protected readonly pokemonStore = inject(PokemonStore);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  readonly zone = input.required<ZoneId>();
  /** «in the Coast», already translated */
  readonly where = input.required<string>();
  readonly picked = output<number>();
  readonly closed = output<void>();

  /** What the server lets be called; null until it says */
  protected readonly species = signal<number[] | null>(null);
  protected readonly failed = signal(false);
  protected readonly query = signal('');
  protected readonly chosenId = signal<number | null>(null);

  protected readonly rows = computed(() => {
    const allowed = new Set(this.species());
    const query = plain(this.query());
    const number = /^\d+$/.test(query) ? Number(query) : null;
    return this.pokemonStore
      .pokemons()
      .filter(
        ({ id, displayName }) =>
          allowed.has(id) &&
          (number === null ? plain(displayName).includes(query) : id === number),
      )
      .map(({ id, displayName }) => ({ id, name: displayName }));
  });
  /** The one marked, while the search still shows it */
  protected readonly chosen = computed(
    () => this.rows().find(({ id }) => id === this.chosenId()) ?? null,
  );

  constructor() {
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.failed.set(false);
    try {
      this.species.set((await firstValueFrom(this.service.whistle(this.zone()))).species);
    } catch {
      this.failed.set(true);
    }
  }

  protected search(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected close(event?: Event): void {
    event?.preventDefault();
    this.closed.emit();
  }
}
