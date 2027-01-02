import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { firstValueFrom, Observable } from 'rxjs';
import { Camp } from '../../models/camp.model';
import { PokemonCopy } from '../../models/capture.model';
import { CampService } from '../../services/camp.service';
import { MiniSpriteComponent } from '../../shared/Friends/Trades/mini-sprite';
import { PgIconComponent } from '../../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { SoundService } from '../../sound/sound.service';
import { CaptureStore } from '../../store/capture.store';
import { PokemonStore } from '../../store/pokemon.store';

type Member = { copy: PokemonCopy; name: string };

/**
 * The Camp of the shiny token shop: its places and, for an empty one, the Pokémon of the Boxes that
 * may go in. The working ones and those of the last level may; the reserved ones may not.
 */
@Component({
  selector: 'app-camp-dialog',
  templateUrl: './camp-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MiniSpriteComponent, PgIconComponent, TranslatePipe],
})
export class CampDialogComponent {
  private readonly service = inject(CampService);
  private readonly captureStore = inject(CaptureStore);
  private readonly pokemonStore = inject(PokemonStore);
  private readonly sound = inject(SoundService);

  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  private readonly camp = signal<Camp | null>(null);
  protected readonly failed = signal(false);
  protected readonly saving = signal(false);
  /** The empty place a Pokémon is being chosen for, and the one chosen so far */
  protected readonly picking = signal<number | null>(null);
  protected readonly chosen = signal<number | null>(null);

  private readonly names = computed(
    () => new Map(this.pokemonStore.pokemons().map((pokemon) => [pokemon.id, pokemon.displayName])),
  );

  private member(copy: PokemonCopy): Member {
    return { copy, name: copy.nickname ?? this.names().get(copy.pokemonId) ?? '' };
  }

  protected readonly places = computed(() => {
    const camp = this.camp();
    const copies = new Map(this.captureStore.copies().map((copy) => [copy.id, copy]));
    return Array.from({ length: camp?.slots ?? 0 }, (_, index) => {
      const number = index + 1;
      const copy = copies.get(camp!.members.find(({ place }) => place === number)?.copyId ?? 0);
      return { number, member: copy ? this.member(copy) : null };
    });
  });

  protected readonly full = computed(() => this.places().every(({ member }) => member));
  protected readonly empty = computed(() => this.places().every(({ member }) => !member));

  /** Those of the Boxes that are not in the Camp yet, in the order of the Boxes */
  protected readonly candidates = computed(() => {
    const inside = new Set(this.camp()?.members.map(({ copyId }) => copyId));
    return this.captureStore
      .copies()
      .filter((copy) => copy.teamSlot === null && !copy.reserved && !inside.has(copy.id))
      .sort((one, other) => one.box! - other.box! || one.slot! - other.slot!)
      .map((copy) => this.member(copy));
  });

  constructor() {
    void this.run(this.service.camp());
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  protected pick(place: number): void {
    this.sound.play('select');
    this.picking.set(place);
    this.chosen.set(null);
  }

  protected choose(copyId: number): void {
    this.sound.play('select');
    this.chosen.set(copyId);
  }

  protected cancel(): void {
    this.picking.set(null);
    this.chosen.set(null);
  }

  protected async add(): Promise<void> {
    const [place, copyId] = [this.picking(), this.chosen()];
    if (place !== null && copyId !== null) {
      await this.run(this.service.put(place, copyId));
      this.cancel();
    }
  }

  protected remove(place: number): void {
    this.sound.play('select');
    void this.run(this.service.remove(place));
  }

  protected close(event?: Event): void {
    event?.preventDefault();
    this.closed.emit();
  }

  /** One request at a time; a refused one reads again what there is */
  private async run(request: Observable<Camp>): Promise<void> {
    this.saving.set(true);
    this.failed.set(false);
    try {
      this.camp.set(await firstValueFrom(request));
    } catch {
      this.failed.set(true);
      this.captureStore.reloadCopies();
      this.camp.set(await firstValueFrom(this.service.camp()).catch(() => this.camp()));
    } finally {
      this.saving.set(false);
    }
  }
}
