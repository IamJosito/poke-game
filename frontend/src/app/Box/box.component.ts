import { DOCUMENT, NgOptimizedImage } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { isLocked, PokemonCopy, Recycled, TEAM_SIZE } from '../models/capture.model';
import { Pokemon } from '../models/pokemon.model';
import { ReleaseCaptchaComponent } from '../Pokedex/ReleaseCaptcha/release-captcha';
import { LeavingItemsComponent } from '../shared/HeldItems/leaving-items';
import { ConfirmDialogComponent } from '../shared/ConfirmDialog/confirm-dialog';
import { SpeciesNumberPipe } from '../shared/SpeciesNumberPipe/species-number.pipe';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { WorkBadgeComponent } from '../shared/WorkBadge/work-badge';
import { SoundService } from '../sound/sound.service';
import { Router, RouterLink } from '@angular/router';
import { loadSpeciesTypes, SpeciesTypes } from '../catalog/pokedex-catalog';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { TypeLabelComponent } from '../shared/TypeLabel/type-label';
import { BoxPosition } from './box-position';
import { TranslationKey } from '../i18n/translations';
import { LanguageService } from '../services/language.service';
import { ToastService } from '../shared/Toast/toast.service';
import { WorkshopStore } from '../store/workshop.store';
import { setTeam, TeamDrop } from '../services/guest-team';
import { TeamService } from '../services/team.service';
import { AuthStore } from '../store/auth.store';
import { CaptureStore } from '../store/capture.store';
import { ShinyShopStore } from '../store/shiny-shop.store';
import { SavedTeamsComponent } from './SavedTeams/saved-teams';
import { PokemonStore } from '../store/pokemon.store';
import { CampDialogComponent } from './Camp/camp-dialog';
import { menuPlace } from './menu-place';
import { menuIconUrl, shinySpriteUrl, spriteUrl } from '../transformer/pokemon.transformer';
import { AmountPipe } from '../shared/AmountPipe/amount.pipe';
import { pagePoint, pageRect } from '../shared/page-zoom';

/** A slot of the box on screen: empty when the copy is null */
type Slot = { index: number; copy: PokemonCopy | null; pokemon: Pokemon | null };

/**
 * A copy that is being dragged with the pointer. It only counts as a drag once it has moved a bit.
 * When it is one of the selected copies, all of them go along in [copies].
 */
type Drag = {
  copy: PokemonCopy;
  /** It comes from the team, which only lets one go at a time */
  fromTeam: boolean;
  copies: PokemonCopy[];
  pokemon: Pokemon;
  startX: number;
  startY: number;
  x: number;
  y: number;
  active: boolean;
};

/** A place of the team on screen: empty when the copy is null */
type TeamPlace = { index: number; copy: PokemonCopy | null; pokemon: Pokemon | null };

/** The menu of a copy, and where it is drawn next to it */
type OpenMenu = { copy: PokemonCopy; team: boolean; place: { left: number; top: number } };

/** How far the pointer has to travel before a press becomes a drag, so a click still opens the menu */
const DRAG_THRESHOLD_PX = 6;

/** Holding a dragged Pokémon over an arrow changes the box after this long, and again after the same time */
export const ARROW_HOVER_MS = 700;

/**
 * The Pokémon of the trainer, copy by copy, in boxes of 30 slots, with the team and the one that
 * is looked at.
 */
@Component({
  selector: 'app-box',
  templateUrl: './box.component.html',
  styleUrl: './box.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AmountPipe,
    TranslatePipe,
    SpeciesNumberPipe,
    NgOptimizedImage,
    RouterLink,
    PgIconComponent,
    TypeLabelComponent,
    ReleaseCaptchaComponent,
    ConfirmDialogComponent,
    LeavingItemsComponent,
    CampDialogComponent,
    SavedTeamsComponent,
    WorkBadgeComponent,
  ],
  host: {
    class: 'block h-full',
    '(document:keydown)': 'onKeydown($event)',
    '(document:click)': 'onClickAnywhere($event)',
  },
})
export class BoxComponent {
  protected readonly isLocked = isLocked;
  protected readonly pokemonStore = inject(PokemonStore);
  protected readonly captureStore = inject(CaptureStore);
  protected readonly authStore = inject(AuthStore);
  protected readonly shinyShop = inject(ShinyShopStore);
  /** The dialog of the Camp, which the shiny token shop unlocks */
  protected readonly campOpen = signal(false);
  /** The dialog of the saved teams, which the shiny token shop unlocks */
  protected readonly savedTeamsOpen = signal(false);
  private readonly sound = inject(SoundService);
  private readonly toasts = inject(ToastService);
  private readonly language = inject(LanguageService);
  private readonly workshop = inject(WorkshopStore);
  private readonly teamService = inject(TeamService);
  private readonly router = inject(Router);
  private readonly position = inject(BoxPosition);
  private readonly document = inject(DOCUMENT);
  private readonly firstOption = viewChild<ElementRef<HTMLButtonElement>>('firstOption');

  protected readonly menuIconUrl = menuIconUrl;
  protected readonly shinySpriteUrl = shinySpriteUrl;
  protected readonly spriteUrl = spriteUrl;

  /** The box on screen, starting at 1 */
  private readonly requestedBox = signal(this.position.box);

  /** Copy waiting for the captcha to be solved before it is released */
  protected readonly releaseCandidate = signal<PokemonCopy | null>(null);

  /** Sorting every box moves every Pokémon, so it asks first */
  protected readonly confirmingSortAll = signal(false);

  /** The moves and sorts the API has not answered yet: the box stays usable meanwhile */
  protected readonly saving = computed(() => this.captureStore.pendingMoves() > 0);

  /** In this mode a click picks or drops a copy, and the copies picked move and go to the bin together */
  protected readonly selecting = signal(false);
  private readonly selectedIds = signal<ReadonlySet<number>>(new Set());

  /** The selected copies that are still in the Boxes, in the order of the Boxes */
  protected readonly selectedCopies = computed(() =>
    this.captureStore.copies().filter((copy) => this.selectedIds().has(copy.id)),
  );

  /** Copies dropped in the bin, waiting for the warning to be accepted */
  protected readonly trashCandidates = signal<PokemonCopy[] | null>(null);
  protected readonly trashReleasable = computed(() =>
    (this.trashCandidates() ?? []).filter((copy) => !isLocked(copy) && !copy.working),
  );
  protected readonly trashKept = computed(
    () => (this.trashCandidates()?.length ?? 0) - this.trashReleasable().length,
  );
  protected readonly trashOnlyPokemon = computed(() => {
    const [only, ...others] = this.trashReleasable();
    return only && !others.length ? (this.pokemonById().get(only.pokemonId) ?? null) : null;
  });

  /** The pointer is on the bin, dragging copies or not */
  protected readonly overTrash = signal(false);
  /** Why the bin did not take what was dropped in it: protected copies, or every one there is */
  protected readonly trashRefused = signal<TranslationKey | null>(null);

  /** The bin opens for what is dragged over it, or when the pointer is on it with copies selected */
  protected readonly trashOpen = computed(() => {
    const drag = this.drag();
    if (drag?.active) {
      return this.overTrash() && drag.copies.some((copy) => !isLocked(copy));
    }
    return this.overTrash() && this.selectedCopies().length > 0;
  });
  protected readonly trashRefusing = computed(() => {
    const drag = this.drag();
    return !!drag?.active && this.overTrash() && drag.copies.every(isLocked);
  });

  /** Menu with the options of a copy, open next to its slot or its place in the team */
  protected readonly menu = signal<OpenMenu | null>(null);
  private readonly grid = viewChild<ElementRef<HTMLElement>>('grid');
  /** The menu follows the copy, so it shows its new protection at once */
  protected readonly menuOf = computed(() => {
    const open = this.menu();
    const copy = open && this.captureStore.copies().find(({ id }) => id === open.copy.id);
    const pokemon = copy ? this.pokemonById().get(copy.pokemonId) : undefined;
    return open && copy && pokemon ? { copy, pokemon, team: open.team, place: open.place } : null;
  });

  private readonly speciesTypes = signal<SpeciesTypes | null>(null);
  protected readonly types = computed(
    () => this.speciesTypes()?.[this.preview()?.pokemon.id ?? 0] ?? [],
  );

  /** Copy under the pointer or with the focus, and the one that was chosen last: the left panel shows them */
  private readonly hoveredId = signal<number | null>(null);
  private readonly selectedId = signal<number | null>(null);

  protected readonly drag = signal<Drag | null>(null);
  /** Slot or place of the team under a dragged copy, and the direction of the arrow it is held over */
  protected readonly dropIndex = signal<number | null>(null);
  protected readonly dropTeam = signal<number | null>(null);
  private arrowTimer: ReturnType<typeof setTimeout> | null = null;
  private arrowDirection = 0;
  /** A drag ends with a click on the slot it started from, which must not open the menu */
  private afterDrag = false;

  private readonly pokemonById = computed(
    () => new Map(this.pokemonStore.pokemons().map((pokemon) => [pokemon.id, pokemon])),
  );

  /** Every Box is unlocked, also the empty ones */
  protected readonly boxCount = this.captureStore.boxes;

  /** Keeps the box on screen among the ones there are */
  protected readonly box = computed(() => Math.min(this.requestedBox(), this.boxCount()));

  protected readonly slots = computed((): Slot[] => {
    const byIndex = new Map(
      this.captureStore
        .copies()
        .filter((copy) => copy.box === this.box())
        .map((copy) => [copy.slot, copy]),
    );
    const pokemons = this.pokemonById();
    return Array.from({ length: this.captureStore.boxSize() }, (_, index) => {
      const copy = byIndex.get(index) ?? null;
      return { index, copy, pokemon: copy ? (pokemons.get(copy.pokemonId) ?? null) : null };
    });
  });

  /** The team in its order, which the API lists first; the empty places come after */
  private readonly teamCopies = computed(() =>
    this.captureStore.copies().filter((copy) => copy.teamSlot !== null),
  );
  protected readonly teamSize = TEAM_SIZE;
  protected readonly teamCount = computed(() => this.teamCopies().length);
  protected readonly team = computed((): TeamPlace[] => {
    const copies = this.teamCopies();
    const pokemons = this.pokemonById();
    return Array.from({ length: TEAM_SIZE }, (_, index) => {
      const copy = copies[index] ?? null;
      return { index, copy, pokemon: copy ? (pokemons.get(copy.pokemonId) ?? null) : null };
    });
  });

  /** What the left panel shows: the copy the pointer or focus is on, else the one chosen last */
  protected readonly preview = computed(() => {
    const copies = this.captureStore.copies();
    const id =
      this.drag()?.copy.id ?? this.hoveredId() ?? this.menu()?.copy.id ?? this.selectedId();
    const copy = copies.find((other) => other.id === id);
    const pokemon = copy ? this.pokemonById().get(copy.pokemonId) : undefined;
    if (!copy || !pokemon) {
      return null;
    }
    const levelTotal = copy.experience + copy.experienceToNext;
    return {
      copy,
      pokemon,
      experiencePercent: levelTotal ? (copy.experience * 100) / levelTotal : 100,
    };
  });

  protected readonly candidatePokemon = computed(() => {
    const copy = this.releaseCandidate();
    return copy ? (this.pokemonById().get(copy.pokemonId) ?? null) : null;
  });

  /** Nothing to show until the copies have arrived at least once */
  protected readonly opening = computed(
    () => this.captureStore.copiesLoading() && !this.captureStore.copies().length,
  );

  constructor() {
    this.captureStore.loadCopies();
    if (!this.shinyShop.shop()) {
      void this.shinyShop.load();
    }
    void loadSpeciesTypes().then((loaded) => this.speciesTypes.set(loaded));
    // The options of a copy get the focus as they open, so the keyboard can reach them
    effect(() => this.firstOption()?.nativeElement.focus());
    inject(DestroyRef).onDestroy(() => this.stopDragging());
  }

  /** The first box follows the last one and the other way round, so both arrows always lead somewhere */
  protected goTo(box: number): void {
    const count = this.boxCount();
    const target = ((((box - 1) % count) + count) % count) + 1;
    this.menu.set(null);
    if (target !== this.box()) {
      this.sound.play('cursor');
      this.requestedBox.set(target);
      this.position.box = target;
    }
  }

  protected isReleasing(copy: PokemonCopy): boolean {
    return this.captureStore.releasingCopyIds().includes(copy.id);
  }

  protected isDragged(copy: PokemonCopy): boolean {
    const drag = this.drag();
    return !!drag?.active && drag.copies.some((other) => other.id === copy.id);
  }

  protected isSelected(copy: PokemonCopy): boolean {
    return this.selecting() && this.selectedIds().has(copy.id);
  }

  protected toggleProtection(copy: PokemonCopy): void {
    this.sound.play('select');
    this.menu.set(null);
    this.captureStore.protectCopy(copy, !copy.protected);
  }

  /** Starts picking several copies, with the one whose menu was open already picked */
  protected startSelecting(copy: PokemonCopy): void {
    this.sound.play('select');
    this.menu.set(null);
    this.selecting.set(true);
    this.selectedIds.set(new Set(copy.working ? [] : [copy.id]));
  }

  protected stopSelecting(): void {
    this.sound.play('back');
    this.selecting.set(false);
    this.selectedIds.set(new Set());
  }

  /** A click on the bin sends it the selected copies, which is how the keyboard reaches it */
  protected onTrashClick(): void {
    const selected = this.selectedCopies();
    if (selected.length) {
      this.dropInTrash(selected);
    }
  }

  /** Asks before releasing what was dropped in the bin; protected copies never go in, nor the last one */
  private dropInTrash(copies: PokemonCopy[]): void {
    const taken = copies.filter((copy) => !isLocked(copy) && !copy.working);
    const refused = copies.every(isLocked)
      ? 'box.trashProtected'
      : this.captureStore.leavesNone(taken)
        ? 'box.releaseLast'
        : null;
    if (refused) {
      this.sound.play('wrong');
      this.trashRefused.set(refused);
      return;
    }
    this.sound.play('open');
    this.trashRefused.set(null);
    this.trashCandidates.set(copies);
  }

  protected cancelTrash(): void {
    this.sound.play('close');
    this.trashCandidates.set(null);
  }

  protected confirmTrash(): void {
    const copies = this.trashReleasable();
    this.trashCandidates.set(null);
    this.sound.play('release');
    void this.captureStore.releaseCopies(copies).then((recycled) => this.tellRecycled(recycled));
    this.selecting.set(false);
    this.selectedIds.set(new Set());
  }

  protected openCamp(): void {
    this.sound.play('open');
    this.menu.set(null);
    this.campOpen.set(true);
  }

  protected openSavedTeams(): void {
    this.sound.play('open');
    this.menu.set(null);
    this.savedTeamsOpen.set(true);
  }

  protected hover(copy: PokemonCopy | null): void {
    this.hoveredId.set(copy?.id ?? null);
  }

  /** A click or the keyboard on a slot opens the options of its copy; another one closes them */
  protected onSlotClick(event: MouseEvent, slot: Slot): void {
    const { copy } = slot;
    // `detail` is 0 for the keyboard, which never drags
    if ((this.afterDrag && event.detail > 0) || !copy) {
      this.afterDrag = false;
      return;
    }
    this.selectedId.set(copy.id);
    this.trashRefused.set(null);
    if (this.selecting()) {
      // One that works cannot be picked, but one picked before it started can be let go
      const ids = new Set(this.selectedIds());
      const blocked = copy.working && !ids.has(copy.id);
      this.sound.play(blocked ? 'wrong' : 'cursor');
      if (!ids.delete(copy.id) && !blocked) {
        ids.add(copy.id);
      }
      this.selectedIds.set(ids);
      return;
    }
    this.toggleMenu(copy, false, event.currentTarget as HTMLElement);
  }

  /** A click or the keyboard on a member of the team opens its options, as in the slots */
  protected onTeamClick(event: MouseEvent, place: TeamPlace): void {
    const { copy } = place;
    if ((this.afterDrag && event.detail > 0) || !copy) {
      this.afterDrag = false;
      return;
    }
    this.selectedId.set(copy.id);
    this.trashRefused.set(null);
    if (!this.selecting()) {
      this.toggleMenu(copy, true, event.currentTarget as HTMLElement);
    }
  }

  private toggleMenu(copy: PokemonCopy, team: boolean, slot: HTMLElement): void {
    if (this.menu()?.copy.id === copy.id) {
      this.menu.set(null);
    } else {
      this.sound.play('open');
      const host = this.grid()!.nativeElement;
      const place = menuPlace(pageRect(slot), pageRect(host), pageRect(host.parentElement!));
      this.menu.set({ copy, team, place });
    }
  }

  /** Puts a copy of the Boxes last in the team, which has to have room */
  protected joinTeam(copy: PokemonCopy): void {
    this.menu.set(null);
    const ids = this.teamIds();
    if (copy.working || copy.reserved) {
      this.refuse(copy.working ? 'errors.teamWorking' : 'errors.reserved');
    } else if (ids.length < TEAM_SIZE) {
      this.changeTeam([...ids, copy.id]);
    }
  }

  /** Sends a member of the team back to the first free slot of the Boxes */
  protected leaveTeam(copy: PokemonCopy): void {
    this.menu.set(null);
    this.changeTeam(this.teamIds().filter((id) => id !== copy.id));
  }

  private teamIds(): number[] {
    return this.teamCopies().map(({ id }) => id);
  }

  private refuse(error: TranslationKey): void {
    this.sound.play('wrong');
    this.captureStore.refuseChange(error);
  }

  /**
   * The team becomes [ids] in that order. The ones that leave go to [to], else where the one that
   * came in was, else to the first free slot; nothing changes when one of them does not fit.
   */
  private changeTeam(ids: number[], to?: TeamDrop): void {
    if (ids.join() === this.teamIds().join()) {
      return;
    }
    const held = this.captureStore
      .copies()
      .filter(({ id, heldItem }) => heldItem && ids.includes(id))
      .map(({ heldItem }) => heldItem);
    if (new Set(held).size < held.length) {
      this.refuse('errors.teamItemRepeated');
      return;
    }
    const changed = setTeam(this.captureStore.copies(), ids, to);
    if (!changed) {
      this.refuse('errors.teamBoxesFull');
      return;
    }
    this.sound.play('cursor');
    void this.captureStore.changeCopies(
      changed,
      () => this.teamService.setTeam(ids, to),
      'errors.team',
      'errors.teamBoxesFull',
    );
  }

  /**
   * A copy dropped on a place of the team: a member changes places, one of the Boxes takes the
   * place of the member there, or the last one when the place is empty.
   */
  private dropInTeam(drag: Drag, index: number): void {
    const ids = this.teamIds();
    if (drag.copies.length > 1 || drag.copy.working) {
      this.refuse(drag.copy.working ? 'errors.teamWorking' : 'errors.teamOne');
      return;
    }
    if (drag.copy.reserved) {
      this.refuse('errors.reserved');
      return;
    }
    if (drag.fromTeam) {
      ids.splice(ids.indexOf(drag.copy.id), 1);
      ids.splice(Math.min(index, ids.length), 0, drag.copy.id);
    } else if (index < ids.length) {
      ids[index] = drag.copy.id;
    } else {
      ids.push(drag.copy.id);
    }
    this.changeTeam(ids);
  }

  /** A member dropped on a slot of the box goes there, and the copy in that slot takes its place */
  private dropFromTeam(copy: PokemonCopy, slot: number): void {
    const occupant = this.slots()[slot]?.copy;
    if (occupant?.working || occupant?.reserved) {
      this.refuse(occupant.working ? 'errors.teamWorking' : 'errors.reserved');
      return;
    }
    const ids = this.teamIds();
    const place = ids.indexOf(copy.id);
    if (occupant) {
      ids[place] = occupant.id;
    } else {
      ids.splice(place, 1);
    }
    this.changeTeam(ids, { box: this.box(), slot });
  }

  /** The data of a copy has a screen of its own */
  protected openData(copy: PokemonCopy): void {
    this.sound.play('open');
    this.menu.set(null);
    void this.router.navigate(['/box', copy.id]);
  }

  protected askToRelease(copy: PokemonCopy): void {
    this.menu.set(null);
    this.releaseCandidate.set(copy);
  }

  protected cancelRelease(): void {
    this.releaseCandidate.set(null);
  }

  protected release(copy: PokemonCopy): void {
    this.releaseCandidate.set(null);
    this.sound.play('release');
    void this.captureStore.releaseCopy(copy).then((recycled) => this.tellRecycled(recycled));
  }

  /** What the recycling gave, which is also in the Bag and the Workshop from now */
  private tellRecycled(recycled: Recycled | undefined): void {
    if (!recycled) {
      return;
    }
    const { materials, lost } = recycled;
    if (materials.length) {
      const list = materials
        .map(
          ({ itemId, quantity }) =>
            `${quantity} × ${this.language.translate(`materials.${itemId}` as TranslationKey)}`,
        )
        .join(', ');
      this.toasts.success(this.language.translate('box.recycled', { materials: list }));
      void this.workshop.load();
    }
    if (lost) {
      this.toasts.error(this.language.translate('box.recycleFull', { count: lost }));
    }
  }

  /** Sorts only the box on screen, which needs no warning */
  protected sortBox(): void {
    this.sound.play('select');
    this.menu.set(null);
    this.captureStore.sortCopies(this.box());
  }

  protected askToSortAll(): void {
    this.menu.set(null);
    this.confirmingSortAll.set(true);
  }

  protected cancelSortAll(): void {
    this.confirmingSortAll.set(false);
  }

  protected sortAll(): void {
    this.confirmingSortAll.set(false);
    this.sound.play('select');
    this.captureStore.sortCopies(null);
  }

  protected onClickAnywhere(event: MouseEvent): void {
    if (!(event.target as HTMLElement).closest('[data-menu], [data-slot-button]')) {
      this.menu.set(null);
    }
  }

  /** Left and right, or A and D, change the box; Escape closes the menu or leaves the selection */
  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      if (this.menu()) {
        this.menu.set(null);
      } else if (this.selecting()) {
        this.stopSelecting();
      }
      return;
    }
    // The letters and arrows of a field, or of a dialog like the friends panel, are its own
    const elsewhere =
      event.target instanceof Element && !!event.target.closest('input, select, textarea, dialog');
    if (
      elsewhere ||
      this.releaseCandidate() ||
      this.confirmingSortAll() ||
      this.trashCandidates() ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    ) {
      return;
    }
    const steps: Record<string, number> = {
      ArrowLeft: -1,
      a: -1,
      A: -1,
      ArrowRight: 1,
      d: 1,
      D: 1,
    };
    const step = steps[event.key];
    if (step) {
      event.preventDefault();
      this.goTo(this.box() + step);
    }
  }

  /** A press on a slot or on a member of the team, which becomes a drag once the pointer moves */
  protected onPointerDown(event: PointerEvent, place: Slot | TeamPlace, fromTeam = false): void {
    this.afterDrag = false;
    const { copy, pokemon } = place;
    if (!copy || !pokemon || event.button > 0 || copy.working || this.isReleasing(copy)) {
      return;
    }
    const { x, y } = pagePoint(event);
    const group = !fromTeam && this.isSelected(copy) ? this.selectedCopies() : [copy];
    this.drag.set({
      copy,
      fromTeam,
      copies: group,
      pokemon,
      startX: x,
      startY: y,
      x,
      y,
      active: false,
    });
    this.document.addEventListener('pointermove', this.onPointerMove);
    this.document.addEventListener('pointerup', this.onPointerUp);
    this.document.addEventListener('pointercancel', this.onPointerCancel);
  }

  private readonly onPointerMove = (event: PointerEvent): void => {
    const drag = this.drag();
    if (!drag) {
      return;
    }
    const { x, y } = pagePoint(event);
    const far = Math.hypot(x - drag.startX, y - drag.startY) >= DRAG_THRESHOLD_PX;
    if (!drag.active && !far) {
      return;
    }
    if (!drag.active) {
      this.menu.set(null);
      this.trashRefused.set(null);
    }
    this.drag.set({ ...drag, x, y, active: true });

    const { slot, arrow, trash, team } = this.targetAt(event.clientX, event.clientY);
    this.dropIndex.set(slot);
    this.dropTeam.set(team);
    this.overTrash.set(trash);
    this.holdArrow(arrow);
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    const drag = this.drag();
    this.stopDragging();
    if (!drag?.active) {
      return;
    }
    this.afterDrag = true;
    const { slot, trash, team } = this.targetAt(event.clientX, event.clientY);
    if (trash) {
      this.dropInTrash(drag.copies);
    } else if (team !== null) {
      this.dropInTeam(drag, team);
    } else if (slot !== null && drag.fromTeam) {
      this.dropFromTeam(drag.copy, slot);
    } else if (slot !== null) {
      this.sound.play('cursor');
      if (drag.copies.length > 1) {
        this.captureStore.moveCopies(drag.copies, this.box(), slot);
      } else {
        this.captureStore.moveCopy(drag.copy, this.box(), slot);
      }
    }
  };

  private readonly onPointerCancel = (): void => this.stopDragging();

  private stopDragging(): void {
    this.document.removeEventListener('pointermove', this.onPointerMove);
    this.document.removeEventListener('pointerup', this.onPointerUp);
    this.document.removeEventListener('pointercancel', this.onPointerCancel);
    this.holdArrow(0);
    this.dropIndex.set(null);
    this.dropTeam.set(null);
    this.overTrash.set(false);
    this.drag.set(null);
  }

  /**
   * What is under the pointer: a slot of the box, a place of the team, an arrow (-1 previous,
   * 1 next) or the bin
   */
  private targetAt(
    x: number,
    y: number,
  ): { slot: number | null; team: number | null; arrow: number; trash: boolean } {
    // Missing in the test DOM
    const element = this.document.elementFromPoint?.(x, y);
    const slot = element?.closest<HTMLElement>('[data-slot]')?.dataset['slot'];
    const team = element?.closest<HTMLElement>('[data-team-slot]')?.dataset['teamSlot'];
    const arrow = element?.closest<HTMLElement>('[data-arrow]')?.dataset['arrow'];
    return {
      slot: slot === undefined ? null : Number(slot),
      team: team === undefined ? null : Number(team),
      arrow: arrow ? Number(arrow) : 0,
      trash: !!element?.closest('[data-trash]'),
    };
  }

  /** Holding a dragged Pokémon over an arrow walks through the boxes, so it can be dropped in another one */
  private holdArrow(direction: number): void {
    if (direction === this.arrowDirection) {
      return;
    }
    this.arrowDirection = direction;
    if (this.arrowTimer !== null) {
      clearTimeout(this.arrowTimer);
      this.arrowTimer = null;
    }
    if (direction !== 0) {
      const step = () => {
        this.goTo(this.box() + direction);
        this.arrowTimer = setTimeout(step, ARROW_HOVER_MS);
      };
      this.arrowTimer = setTimeout(step, ARROW_HOVER_MS);
    }
  }
}
