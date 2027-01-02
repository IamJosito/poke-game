import { NgOptimizedImage } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { PokemonCopy } from '../../../models/capture.model';
import { Pokemon } from '../../../models/pokemon.model';
import { LinkEvolved } from '../../../models/link-evolution.model';
import { LanguageService } from '../../../services/language.service';
import { LinkCableService } from '../../../services/link-cable.service';
import { PgIconComponent } from '../../../shared/PgIcon/pg-icon';
import { ToastService } from '../../../shared/Toast/toast.service';
import { TranslatePipe } from '../../../shared/TranslatePipe/translate.pipe';
import { SoundService } from '../../../sound/sound.service';
import { CaptureStore } from '../../../store/capture.store';
import { PokemonStore } from '../../../store/pokemon.store';
import { ShinyShopStore } from '../../../store/shiny-shop.store';
import { shinySpriteUrl, spriteUrl } from '../../../transformer/pokemon.transformer';

/** What is on screen: nothing, the question or what came of it */
type Step =
  | { kind: 'closed' }
  | { kind: 'ask' }
  | { kind: 'done'; name: string; into: number; shiny: boolean };

/**
 * «Evolve» in the data of a copy which evolves by trade, for who has the Link Cable. The server says
 * whether it can now, and does it.
 */
@Component({
  selector: 'app-link-cable',
  templateUrl: './link-cable.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, PgIconComponent, TranslatePipe],
  host: { class: 'contents' },
})
export class LinkCableComponent {
  private readonly service = inject(LinkCableService);
  private readonly shinyShop = inject(ShinyShopStore);
  private readonly captureStore = inject(CaptureStore);
  private readonly pokemonStore = inject(PokemonStore);
  private readonly language = inject(LanguageService);
  private readonly toasts = inject(ToastService);
  private readonly sound = inject(SoundService);

  readonly copy = input.required<PokemonCopy>();
  readonly pokemon = input.required<Pokemon>();

  /** The species it can evolve into now */
  protected readonly into = signal<readonly number[]>([]);
  protected readonly step = signal<Step>({ kind: 'closed' });
  protected readonly busy = signal(false);

  protected readonly name = computed(() => this.copy().nickname ?? this.pokemon().displayName);

  protected readonly from = computed(() => this.sprite(this.copy().pokemonId, !!this.copy().shiny));

  protected readonly targets = computed(() =>
    this.into().map((id) => ({
      id,
      url: this.sprite(id, !!this.copy().shiny),
      name: this.speciesName(id),
    })),
  );

  protected readonly targetNames = computed(() =>
    new Intl.ListFormat(this.language.language(), { type: 'disjunction' }).format(
      this.targets().map(({ name }) => name),
    ),
  );

  /** What makes the server answer differently; a signal of its own so nothing else asks again */
  private readonly asked = computed(() => {
    if (!this.shinyShop.has('link-cable')) {
      return null;
    }
    const { id, pokemonId, heldItem, working, reserved } = this.copy();
    return [id, pokemonId, heldItem, working, reserved].join();
  });

  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    if (!this.shinyShop.shop()) {
      void this.shinyShop.load();
    }
    effect((onCleanup) => {
      const asked = this.asked();
      this.into.set([]);
      if (asked === null) {
        return;
      }
      const subscription = this.service.options(untracked(() => this.copy().id)).subscribe({
        next: ({ into }) => this.into.set(into),
        // Without an answer there is just no button
        error: () => this.into.set([]),
      });
      onCleanup(() => subscription.unsubscribe());
    });
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    effect(() => {
      const dialog = this.dialog()?.nativeElement;
      if (dialog && !dialog.open) {
        dialog.showModal?.();
      }
    });
  }

  protected ask(): void {
    this.sound.play('open');
    this.step.set({ kind: 'ask' });
  }

  protected close(event?: Event): void {
    event?.preventDefault();
    this.sound.play('close');
    this.step.set({ kind: 'closed' });
  }

  protected evolve(): void {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    const name = this.name();
    this.service.evolve(this.copy().id).subscribe({
      next: ({ copy }: LinkEvolved) => {
        this.busy.set(false);
        this.sound.play('evo');
        this.step.set({ kind: 'done', name, into: copy.pokemonId, shiny: !!copy.shiny });
        // The Pokédex counts change too
        this.captureStore.reload();
      },
      error: () => {
        this.busy.set(false);
        this.step.set({ kind: 'closed' });
        this.toasts.error(this.language.translate('linkCable.failed'));
        this.into.set([]);
        this.captureStore.reload();
      },
    });
  }

  protected speciesName(id: number): string {
    return this.pokemonStore.pokemons().find((other) => other.id === id)?.displayName ?? `#${id}`;
  }

  protected sprite(id: number, shiny: boolean): string {
    return shiny ? shinySpriteUrl(id) : spriteUrl(id);
  }
}
