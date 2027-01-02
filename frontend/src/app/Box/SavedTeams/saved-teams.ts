import { NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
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
import { Observable } from 'rxjs';
import { TranslationKey } from '../../i18n/translations';
import {
  SAVED_TEAM_NAME_MAX,
  SavedMember,
  SavedTeam,
  SavedTeams,
} from '../../models/saved-team.model';
import { TEAM_SIZE } from '../../models/capture.model';
import { LanguageService } from '../../services/language.service';
import { SavedTeamService } from '../../services/saved-team.service';
import { MiniSpriteComponent } from '../../shared/Friends/Trades/mini-sprite';
import { PgIconComponent } from '../../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { SoundService } from '../../sound/sound.service';
import { CaptureStore } from '../../store/capture.store';
import { PokemonStore } from '../../store/pokemon.store';

/** What the foot of the dialog is asking or telling about a slot */
type Step =
  | { kind: 'idle' }
  | { kind: 'menu' | 'create' | 'overwrite' | 'rename' | 'remove' | 'missing'; slot: number }
  | { kind: 'used'; slot: number; name: string };

const ERRORS: Record<string, TranslationKey> = {
  NONE_AVAILABLE: 'savedTeams.noneAvailable',
  BOXES_FULL: 'errors.teamBoxesFull',
  ITEM_REPEATED: 'errors.teamItemRepeated',
};

const GONE_KEYS = {
  gone: 'savedTeams.gone',
  working: 'savedTeams.working',
  daycare: 'savedTeams.daycare',
  reserved: 'savedTeams.reserved',
} as const;

/** The saved teams: use one with a tap, save the current one, rename or delete them */
@Component({
  selector: 'app-saved-teams',
  templateUrl: './saved-teams.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MiniSpriteComponent, NgTemplateOutlet, PgIconComponent, TranslatePipe],
})
export class SavedTeamsComponent {
  private readonly service = inject(SavedTeamService);
  private readonly captureStore = inject(CaptureStore);
  private readonly pokemonStore = inject(PokemonStore);
  private readonly language = inject(LanguageService);
  private readonly sound = inject(SoundService);

  readonly closed = output<void>();

  protected readonly nameMax = SAVED_TEAM_NAME_MAX;
  protected readonly saved = signal<SavedTeams | null>(null);
  protected readonly loadFailed = signal(false);
  protected readonly step = signal<Step>({ kind: 'idle' });
  protected readonly error = signal<TranslationKey | null>(null);
  protected readonly busy = signal(false);
  protected readonly draft = signal('');

  /** Every slot there is, with its team if it has one */
  protected readonly rows = computed(() => {
    const saved = this.saved();
    if (!saved) {
      return [];
    }
    return Array.from({ length: saved.slots }, (_, slot) => {
      const team = saved.teams.find((other) => other.slot === slot) ?? null;
      const places = Array.from({ length: TEAM_SIZE }, (_, index) => team?.members[index] ?? null);
      return { slot, team, places };
    });
  });

  /** The team the foot is about */
  protected readonly selected = computed((): SavedTeam | null => {
    const step = this.step();
    if (step.kind === 'idle') {
      return null;
    }
    return this.saved()?.teams.find(({ slot }) => slot === step.slot) ?? null;
  });

  protected readonly availableCount = computed(
    () => this.selected()?.members.filter(({ state }) => state === 'available').length ?? 0,
  );

  /** Who cannot be used of the team about to be used, and why, in one sentence each reason */
  protected readonly missing = computed(() => {
    const members = this.selected()?.members.filter(({ state }) => state !== 'available') ?? [];
    const sentences = members.map((member) =>
      this.language.translate(GONE_KEYS[member.state as keyof typeof GONE_KEYS], {
        name: this.nameOf(member),
      }),
    );
    return new Intl.ListFormat(this.language.language(), { type: 'conjunction' }).format(sentences);
  });

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
    this.load();
  }

  protected load(): void {
    this.loadFailed.set(false);
    this.service.list().subscribe({
      next: (saved) => this.saved.set(saved),
      error: () => this.loadFailed.set(true),
    });
  }

  protected nameOf(member: SavedMember): string {
    return (
      member.nickname ??
      this.pokemonStore.pokemons().find(({ id }) => id === member.pokemonId)?.displayName ??
      `#${member.pokemonId}`
    );
  }

  protected isSelected(slot: number): boolean {
    const step = this.step();
    return step.kind !== 'idle' && step.slot === slot;
  }

  protected close(event?: Event): void {
    event?.preventDefault();
    this.sound.play('close');
    this.closed.emit();
  }

  /** Back to the foot that explains the dialog */
  protected cancel(): void {
    this.sound.play('back');
    this.step.set({ kind: 'idle' });
    this.error.set(null);
  }

  protected toggleMenu(slot: number): void {
    const open = this.step().kind === 'menu' && this.isSelected(slot);
    this.ask(open ? { kind: 'idle' } : { kind: 'menu', slot });
  }

  protected askCreate(slot: number): void {
    this.draft.set('');
    this.ask({ kind: 'create', slot });
  }

  protected askOverwrite(slot: number): void {
    this.ask({ kind: 'overwrite', slot });
  }

  protected askRename(team: SavedTeam): void {
    this.draft.set(team.name);
    this.ask({ kind: 'rename', slot: team.slot });
  }

  protected askRemove(slot: number): void {
    this.ask({ kind: 'remove', slot });
  }

  /** With someone missing it says who before changing the team */
  protected use(team: SavedTeam): void {
    const available = team.members.filter(({ state }) => state === 'available').length;
    if (!available) {
      this.ask({ kind: 'idle' });
      this.sound.play('wrong');
      this.error.set('savedTeams.noneAvailable');
    } else if (available < team.members.length) {
      this.ask({ kind: 'missing', slot: team.slot });
    } else {
      this.apply(team);
    }
  }

  protected confirm(): void {
    const step = this.step();
    const team = this.selected();
    const name = this.draft().trim();
    if (step.kind === 'create' && name) {
      this.send(this.service.save(step.slot, name));
    } else if (step.kind === 'rename' && name) {
      this.send(this.service.rename(step.slot, name));
    } else if (step.kind === 'overwrite') {
      this.send(this.service.save(step.slot));
    } else if (step.kind === 'remove') {
      this.send(this.service.delete(step.slot));
    } else if (step.kind === 'missing' && team) {
      this.apply(team);
    }
  }

  protected type(event: Event): void {
    this.draft.set((event.target as HTMLInputElement).value);
  }

  private apply(team: SavedTeam): void {
    this.send(this.service.use(team.slot), () => {
      this.captureStore.reloadCopies();
      this.step.set({ kind: 'used', slot: team.slot, name: team.name });
    });
  }

  private ask(step: Step): void {
    this.sound.play('select');
    this.error.set(null);
    this.step.set(step);
  }

  private send(
    request: Observable<SavedTeams>,
    done: () => void = () => this.step.set({ kind: 'idle' }),
  ): void {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    request.subscribe({
      next: (saved) => {
        this.busy.set(false);
        this.saved.set(saved);
        this.sound.play('select');
        done();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.sound.play('wrong');
        const code = error instanceof HttpErrorResponse ? error.error?.code : undefined;
        this.step.set({ kind: 'idle' });
        this.error.set(ERRORS[code] ?? 'savedTeams.failed');
        // Something else changed meanwhile
        this.load();
        this.captureStore.reloadCopies();
      },
    });
  }
}
