import { faRightLeft } from '@fortawesome/free-solid-svg-icons/faRightLeft';
import { faArrowDownWideShort } from '@fortawesome/free-solid-svg-icons/faArrowDownWideShort';
import { IconComponent } from '../shared/Icon/icon';
import { DecimalPipe, DOCUMENT, NgOptimizedImage, NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { NO_MOTION } from '../shared/reduced-motion';
import { PokemonCopy, TEAM_SIZE } from '../models/capture.model';
import { Pokemon } from '../models/pokemon.model';
import { ReleaseCaptchaComponent } from '../Pokedex/ReleaseCaptcha/release-captcha';
import { ConfirmDialogComponent } from '../shared/ConfirmDialog/confirm-dialog';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { WorkBadgeComponent } from '../shared/WorkBadge/work-badge';
import { SoundService } from '../sound/sound.service';
import { TrashBinComponent } from './TrashBin/trash-bin';
import { PokemonDataComponent } from './PokemonData/pokemon-data';
import { TranslationKey } from '../i18n/translations';
import { setTeam, TeamDrop } from '../services/guest-team';
import { TeamService } from '../services/team.service';
import { CaptureStore } from '../store/capture.store';
import { PokemonStore } from '../store/pokemon.store';
import { menuIconUrl, shinySpriteUrl, spriteUrl } from '../transformer/pokemon.transformer';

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

/** Columns of a box: 30 slots make 5 rows of 6 */
const COLUMNS = 6;

/** How far the pointer has to travel before a press becomes a drag, so a click still opens the menu */
const DRAG_THRESHOLD_PX = 6;

/** Holding a dragged Pokémon over an arrow changes the box after this long, and again after the same time */
export const ARROW_HOVER_MS = 700;

/** Classes of the menu next to a slot, which opens towards the inside of the box so it is never cut off */
const MENU_PLACEMENT = {
  left: 'left-1',
  right: 'right-1',
  below: 'top-full',
  above: 'bottom-full',
} as const;

/**
 * The Pokémon of the trainer, copy by copy, in boxes of 30 slots. It is a modal that any screen
 * can open, so it removes itself by asking its parent to stop rendering it.
 */
@Component({
  selector: 'app-box',
  templateUrl: './box.component.html',
  styleUrls: ['./box.component.scss', './PokemonData/data-row.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IconComponent,
    TranslatePipe,
    DecimalPipe,
    NgOptimizedImage,
    NgTemplateOutlet,
    PokemonDataComponent,
    ReleaseCaptchaComponent,
    ConfirmDialogComponent,
    TrashBinComponent,
    WorkBadgeComponent,
  ],
})
export class BoxComponent {
  protected readonly icons = { sortBox: faRightLeft, sortAll: faArrowDownWideShort };
  protected readonly pokemonStore = inject(PokemonStore);
  protected readonly captureStore = inject(CaptureStore);
  private readonly sound = inject(SoundService);
  private readonly teamService = inject(TeamService);
  private readonly noMotion = inject(NO_MOTION);
  private readonly document = inject(DOCUMENT);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly firstOption = viewChild<ElementRef<HTMLButtonElement>>('firstOption');

  /** On a page of its own instead of over another one: no backdrop, and no way to close it */
  readonly page = input(false);
  readonly closed = output<void>();

  protected readonly columns = COLUMNS;
  protected readonly menuIconUrl = menuIconUrl;
  protected readonly shinySpriteUrl = shinySpriteUrl;
  protected readonly spriteUrl = spriteUrl;

  /** The box on screen, starting at 1 */
  private readonly requestedBox = signal(1);

  /** The system setting is only known in the browser, so the server renders with motion */
  protected readonly still = signal(false);

  /** Copy whose data is open over the box, followed by its id so a new nickname shows */
  private readonly detailedId = signal<number | null>(null);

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
    (this.trashCandidates() ?? []).filter((copy) => !copy.protected && !copy.working),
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
  /** Protected copies were dropped in the bin, which did not take them */
  protected readonly trashRefused = signal(false);

  /** The bin opens for what is dragged over it, or when the pointer is on it with copies selected */
  protected readonly trashOpen = computed(() => {
    const drag = this.drag();
    if (drag?.active) {
      return this.overTrash() && drag.copies.some((copy) => !copy.protected);
    }
    return this.overTrash() && this.selectedCopies().length > 0;
  });
  protected readonly trashRefusing = computed(() => {
    const drag = this.drag();
    return !!drag?.active && this.overTrash() && drag.copies.every((copy) => copy.protected);
  });

  /** Menu with the options of a copy, open next to its slot or its place in the team */
  protected readonly menu = signal<{ copy: PokemonCopy; index: number; team: boolean } | null>(
    null,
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

  protected readonly detailed = computed(() => {
    const copy = this.captureStore.copies().find(({ id }) => id === this.detailedId());
    const pokemon = copy ? this.pokemonById().get(copy.pokemonId) : undefined;
    return copy && pokemon ? { copy, pokemon } : null;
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
    afterNextRender(() => {
      this.still.set(this.noMotion());
      // A modal dialog traps the focus. `showModal` is missing in the test DOM
      const dialog = this.dialog().nativeElement;
      if (this.page()) {
        dialog.show?.();
      } else {
        dialog.showModal?.();
      }
    });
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

  /** Asks before releasing what was dropped in the bin; protected copies never go in */
  private dropInTrash(copies: PokemonCopy[]): void {
    if (copies.every((copy) => copy.protected)) {
      this.sound.play('wrong');
      this.trashRefused.set(true);
      return;
    }
    this.sound.play('open');
    this.trashRefused.set(false);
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
    this.captureStore.releaseCopies(copies);
    this.selecting.set(false);
    this.selectedIds.set(new Set());
  }

  /** Beside the team on wide screens, under it on phones, where the team is a row */
  protected menuPlacement(index: number, team = false): string {
    if (team) {
      return index >= TEAM_SIZE / 2
        ? 'team-menu-end right-0 top-full'
        : 'team-menu-start left-0 top-full';
    }
    const column = index % COLUMNS;
    const row = Math.floor(index / COLUMNS);
    return [
      column >= COLUMNS / 2 ? MENU_PLACEMENT.right : MENU_PLACEMENT.left,
      row >= 3 ? MENU_PLACEMENT.above : MENU_PLACEMENT.below,
    ].join(' ');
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
    this.trashRefused.set(false);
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
    this.toggleMenu(copy, slot.index, false);
  }

  /** A click or the keyboard on a member of the team opens its options, as in the slots */
  protected onTeamClick(event: MouseEvent, place: TeamPlace): void {
    const { copy } = place;
    if ((this.afterDrag && event.detail > 0) || !copy) {
      this.afterDrag = false;
      return;
    }
    this.selectedId.set(copy.id);
    this.trashRefused.set(false);
    if (!this.selecting()) {
      this.toggleMenu(copy, place.index, true);
    }
  }

  private toggleMenu(copy: PokemonCopy, index: number, team: boolean): void {
    if (this.menu()?.copy.id === copy.id) {
      this.menu.set(null);
    } else {
      this.sound.play('open');
      this.menu.set({ copy, index, team });
    }
  }

  /** Puts a copy of the Boxes last in the team, which has to have room */
  protected joinTeam(copy: PokemonCopy): void {
    this.menu.set(null);
    const ids = this.teamIds();
    if (copy.working) {
      this.refuse('errors.teamWorking');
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
    if (occupant?.working) {
      this.refuse('errors.teamWorking');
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

  protected openDetail(copy: PokemonCopy): void {
    this.sound.play('open');
    this.menu.set(null);
    this.detailedId.set(copy.id);
  }

  protected closeDetail(): void {
    this.sound.play('close');
    this.detailedId.set(null);
  }

  protected askToRelease(copy: PokemonCopy): void {
    this.menu.set(null);
    this.detailedId.set(null);
    this.releaseCandidate.set(copy);
  }

  protected cancelRelease(): void {
    this.releaseCandidate.set(null);
  }

  protected release(copy: PokemonCopy): void {
    this.releaseCandidate.set(null);
    this.sound.play('release');
    this.captureStore.releaseCopy(copy);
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

  protected close(): void {
    this.closed.emit();
  }

  /** Escape closes the menu first, then leaves the selection, and closes the box after that */
  protected onCancel(event: Event): void {
    event.preventDefault();
    if (this.menu()) {
      this.menu.set(null);
    } else if (this.selecting()) {
      this.stopSelecting();
    } else {
      this.close();
    }
  }

  /** The dialog covers the whole window, so a click on it is a click outside the box */
  protected onDialogClick(event: MouseEvent): void {
    const target = event.target as HTMLElement;
    if (target === this.dialog().nativeElement) {
      if (!this.page()) {
        this.close();
      }
    } else if (!target.closest('[data-menu], [data-slot-button]')) {
      this.menu.set(null);
    }
  }

  /** Left and right, or A and D, change the box */
  protected onKeydown(event: KeyboardEvent): void {
    if (
      this.detailed() ||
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
    const group = !fromTeam && this.isSelected(copy) ? this.selectedCopies() : [copy];
    this.drag.set({
      copy,
      fromTeam,
      copies: group,
      pokemon,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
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
    const far =
      Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) >= DRAG_THRESHOLD_PX;
    if (!drag.active && !far) {
      return;
    }
    if (!drag.active) {
      this.menu.set(null);
      this.trashRefused.set(false);
    }
    this.drag.set({ ...drag, x: event.clientX, y: event.clientY, active: true });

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
