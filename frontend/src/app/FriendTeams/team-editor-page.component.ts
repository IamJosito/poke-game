import { NgOptimizedImage } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { catalogOf, hasSpecies, loadCatalog } from '../catalog/pokedex-catalog';
import { SPECIES_COUNT } from '../catalog/species';
import { FRIEND_TEAM_SIZE, TeamPokemon } from '../models/friend-team.model';
import { MAX_LEARN_LEVEL, TOTAL_POINTS_MAX } from '../models/training.model';
import { LanguageService } from '../services/language.service';
import { CanLeave } from '../shared/can-leave.guard';
import { ConfirmDialogComponent } from '../shared/ConfirmDialog/confirm-dialog';
import { EmptyStateComponent } from '../shared/EmptyState/empty-state';
import { HeldItemIconComponent } from '../shared/HeldItems/held-item-icon';
import { HeldItemNames } from '../shared/HeldItems/held-item-names';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { ToastService } from '../shared/Toast/toast.service';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { TypeLabelComponent } from '../shared/TypeLabel/type-label';
import { SoundService } from '../sound/sound.service';
import { AuthStore } from '../store/auth.store';
import { FriendTeamStore } from '../store/friend-team.store';
import { PokemonStore } from '../store/pokemon.store';
import { PokemonEditorComponent } from '../Training/pokemon-editor';
import { Draft, pointsLeft } from '../Training/training-draft';
import { shinySpriteUrl, spriteUrl } from '../transformer/pokemon.transformer';
import { SpeciesPickerComponent } from './species-picker';
import { TeamItemPickerComponent } from './team-item-picker';
import {
  completeTeam,
  EMPTY_TEAM,
  isSameTeam,
  newMember,
  TeamDraft,
  teamNames,
  teamStats,
} from './team-draft';

/**
 * The editor of a team for the even battles, at /friends/teams/:teamId (`new` for another one):
 * the training zone without its cost, for three Pokémon of any species at level 50. Nothing is sent
 * until «Save team», and leaving with changes that are not saved asks first.
 */
@Component({
  selector: 'app-team-editor-page',
  templateUrl: './team-editor-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ConfirmDialogComponent,
    EmptyStateComponent,
    HeldItemIconComponent,
    NgOptimizedImage,
    PgIconComponent,
    PokemonEditorComponent,
    RouterLink,
    ScreenComponent,
    SpeciesPickerComponent,
    TeamItemPickerComponent,
    TranslatePipe,
    TypeLabelComponent,
  ],
})
export class TeamEditorPageComponent implements CanLeave {
  protected readonly authStore = inject(AuthStore);
  protected readonly store = inject(FriendTeamStore);
  protected readonly speciesCount = SPECIES_COUNT;
  private readonly pokemonStore = inject(PokemonStore);
  private readonly language = inject(LanguageService);
  private readonly toasts = inject(ToastService);
  private readonly sound = inject(SoundService);
  private readonly router = inject(Router);
  protected readonly itemNames = inject(HeldItemNames);

  protected readonly size = FRIEND_TEAM_SIZE;
  protected readonly totalMax = TOTAL_POINTS_MAX;
  /** No level holds a move back here */
  protected readonly learnLevel = MAX_LEARN_LEVEL;

  private readonly routeId = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => Number(params.get('teamId')) || null)),
    { initialValue: null },
  );
  /** The team being edited, null for a new one until it is saved */
  private readonly teamId = linkedSignal(() => this.routeId());

  private readonly original = computed(
    (): { id: number | null; team: TeamDraft } => {
      const id = this.teamId();
      return { id, team: this.store.teams().find((team) => team.id === id)?.pokemon ?? EMPTY_TEAM };
    },
    // A reload of the teams must not undo what is being written
    { equal: (a, b) => a.id === b.id && isSameTeam(a.team, b.team) },
  );
  protected readonly draft = linkedSignal(() => this.original().team);
  /** With what the Pokémon of the team can have and learn */
  protected readonly catalog = catalogOf(() => this.taken());
  protected readonly dirty = computed(() => !isSameTeam(this.original().team, this.draft()));

  /** The place on screen, below the row of the team */
  private readonly place = signal(0);
  /** The place a Pokémon is being chosen for */
  protected readonly choosingFor = signal<number | null>(null);
  protected readonly choosingItem = signal(false);
  protected readonly saving = signal(false);
  /** Waiting for the answer of the warning about losing changes */
  protected readonly discarding = signal<((leave: boolean) => void) | null>(null);

  protected readonly loading = computed(() => {
    const catalog = this.catalog();
    return (
      this.store.status() === 'loading' ||
      catalog === null ||
      !this.taken().every((id) => hasSpecies(catalog, id))
    );
  });
  protected readonly missing = computed(() => {
    const id = this.teamId();
    return id !== null && !this.store.teams().some((team) => team.id === id);
  });

  private readonly speciesNames = computed(
    () => new Map(this.pokemonStore.pokemons().map(({ id, displayName }) => [id, displayName])),
  );
  protected readonly slots = computed(() =>
    this.draft().map((member, index) => ({
      index,
      selected: member !== null && index === this.place(),
      member: member && {
        name: this.speciesNames().get(member.pokemonId) ?? '',
        sprite: member.shiny ? shinySpriteUrl(member.pokemonId) : spriteUrl(member.pokemonId),
      },
    })),
  );
  protected readonly count = computed(
    () => this.draft().filter((member) => member !== null).length,
  );

  /** The Pokémon on screen, with its stats at level 50 */
  protected readonly current = computed(() => {
    const member = this.draft()[this.place()];
    const catalog = this.catalog();
    const view = this.slots()[this.place()].member;
    return member && catalog && hasSpecies(catalog, member.pokemonId) && view
      ? {
          ...view,
          member,
          types: catalog.species[member.pokemonId],
          stats: teamStats(catalog, member),
          left: pointsLeft(member),
        }
      : null;
  });

  /** Named after its first Pokémon as it is now, numbered among the other teams */
  protected readonly name = computed(() => {
    const catalog = this.catalog();
    const first = this.draft().find((member) => member !== null);
    if (!catalog || !first) {
      return this.language.translate('teams.newTeam');
    }
    const id = this.teamId();
    const teams = this.store.teams();
    const firsts = teams.map((team) =>
      team.id === id ? first.pokemonId : team.pokemon[0].pokemonId,
    );
    const index = teams.findIndex((team) => team.id === id);
    if (index < 0) {
      firsts.push(first.pokemonId);
    }
    return teamNames(firsts, catalog.species, this.language).at(index)!;
  });

  protected readonly taken = computed(() =>
    this.draft().flatMap((member) => (member ? [member.pokemonId] : [])),
  );
  protected readonly leaving = computed(() => {
    const place = this.choosingFor();
    return place === null ? null : (this.draft()[place]?.pokemonId ?? null);
  });
  protected readonly pickerMessage = computed(() => {
    const leaving = this.leaving();
    return leaving === null
      ? this.language.translate('teams.anyone', { total: SPECIES_COUNT })
      : this.language.translate('teams.replaces', {
          name: this.speciesNames().get(leaving) ?? '',
          team: this.name(),
          total: SPECIES_COUNT,
        });
  });

  /** Who holds each item in the rest of the team, which nobody else can hold */
  protected readonly itemHolders = computed(
    () =>
      new Map(
        this.draft().flatMap((member, index): [string, string][] =>
          member?.heldItem && index !== this.place()
            ? [[member.heldItem, this.speciesNames().get(member.pokemonId) ?? '']]
            : [],
        ),
      ),
  );

  private readonly complete = computed(() => completeTeam(this.draft()));
  protected readonly canSave = computed(() => this.complete() !== null && !this.saving());

  constructor() {
    void this.store.load();
  }

  /** Called by the guard of the route: asks first when there is something to lose */
  canLeave(): boolean | Promise<boolean> {
    return !this.dirty() || new Promise((resolve) => this.discarding.set(resolve));
  }

  protected answer(leave: boolean): void {
    const resolve = this.discarding();
    this.discarding.set(null);
    resolve?.(leave);
  }

  /** Shows the Pokémon of that place, or chooses one when it has none */
  protected open(place: number): void {
    if (this.draft()[place]) {
      this.sound.play('select');
      this.place.set(place);
    } else {
      this.choose(place);
    }
  }

  /** Changes the Pokémon on screen or, without one, fills the first empty place */
  protected chooseCurrent(): void {
    this.choose(this.current() ? this.place() : this.draft().indexOf(null));
  }

  private choose(place: number): void {
    this.sound.play('open');
    this.choosingFor.set(place);
  }

  /** The list stays open until what the one picked can have and learn arrives */
  protected async pick(pokemonId: number): Promise<void> {
    const place = this.choosingFor();
    const catalog = await loadCatalog([pokemonId]).catch(() => null);
    if (place === null || this.choosingFor() !== place) {
      return;
    }
    this.choosingFor.set(null);
    if (!catalog) {
      this.toasts.error(this.language.translate('teams.pickFailed'));
      return;
    }
    this.sound.play('place');
    this.put(place, newMember(catalog, pokemonId));
    this.place.set(place);
  }

  protected change(data: Draft): void {
    this.put(this.place(), { ...this.draft()[this.place()]!, ...data });
  }

  protected toggleShiny(): void {
    const member = this.draft()[this.place()]!;
    this.put(this.place(), { ...member, shiny: !member.shiny });
  }

  protected hold(heldItem: string | null): void {
    this.choosingItem.set(false);
    this.sound.play(heldItem ? 'equip' : 'unequip');
    this.put(this.place(), { ...this.draft()[this.place()]!, heldItem });
  }

  private put(place: number, member: TeamPokemon): void {
    this.draft.update((team) => team.map((own, index) => (index === place ? member : own)));
  }

  protected async save(): Promise<void> {
    const pokemon = this.complete();
    if (!pokemon || this.saving()) {
      return;
    }
    const id = this.teamId();
    this.saving.set(true);
    const outcome = await this.store.save(id, pokemon);
    this.saving.set(false);
    if (outcome.kind === 'error') {
      this.toasts.error(this.language.translate(outcome.key));
      return;
    }
    this.sound.play('train');
    this.toasts.success(this.language.translate('teams.done'));
    if (id === null) {
      // It has an address of its own now; the draft is what was saved, so the guard lets it go on
      this.teamId.set(outcome.team.id);
      void this.router.navigate(['/friends/teams', outcome.team.id], { replaceUrl: true });
    }
  }
}
