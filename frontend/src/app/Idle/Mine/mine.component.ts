import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DOCUMENT,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { TranslationKey } from '../../i18n/translations';
import { Pickaxe } from '../../models/mine.model';
import { LanguageService } from '../../services/language.service';
import { GameFrameComponent } from '../../shared/GameFrame/game-frame';
import { PgIconComponent } from '../../shared/PgIcon/pg-icon';
import { PHONE_SCREEN } from '../../shared/phone-screen';
import { PickaxeIconComponent } from '../../shared/PickaxeIcon/pickaxe-icon';
import { CALM_MOTION } from '../../shared/reduced-motion';
import { ScreenComponent } from '../../shared/Screen/screen.component';
import { ToastService } from '../../shared/Toast/toast.service';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { SoundService } from '../../sound/sound.service';
import { AuthStore } from '../../store/auth.store';
import { Finished, MineStore } from '../../store/mine.store';
import { detectedCell, isOver, isUnearthed } from './board';
import { DigBoardComponent } from './DigBoard/dig-board';
import { LeaveMineDialogComponent } from './LeaveDialog/leave-dialog';
import { mineralArt } from './mineral-art';
import { MineResultDialogComponent } from './ResultDialog/result-dialog';

/** How long the mine takes to come down before saying what was won */
export const COLLAPSE_MS = 1100;

/**
 * The mine: the energy and the pickaxe before going in, the rock while digging, and what was won
 * when it ends. Leaving the page keeps the expedition open for later
 */
@Component({
  selector: 'app-mine',
  templateUrl: './mine.component.html',
  styleUrl: './mine.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    PgIconComponent,
    GameFrameComponent,
    TranslatePipe,
    ScreenComponent,
    PickaxeIconComponent,
    LeaveMineDialogComponent,
    DigBoardComponent,
    MineResultDialogComponent,
  ],
  host: { '(document:visibilitychange)': 'onVisibilityChange()' },
})
export class MineComponent {
  protected readonly mine = inject(MineStore);
  protected readonly authStore = inject(AuthStore);
  private readonly toasts = inject(ToastService);
  private readonly language = inject(LanguageService);
  private readonly isPhone = inject(PHONE_SCREEN);
  /** The screen when the page opened: turning the device does not change the rock being dug */
  protected readonly phone = this.isPhone();
  protected readonly legend = [1, 2, 3];
  private readonly document = inject(DOCUMENT);
  private readonly calmMotion = inject(CALM_MOTION);
  private readonly sound = inject(SoundService);
  /** The expedition that has already finished falling */
  private readonly fallen = signal<Finished | null>(null);

  /** While the server answers */
  protected readonly busy = signal(false);
  protected readonly leaving = signal(false);

  /** The rock on screen: the open one, or the one just left while its result shows */
  protected readonly board = computed(() => this.mine.board() ?? this.mine.finished()?.board);
  protected readonly over = computed(() => {
    const board = this.mine.board();
    return !board || isOver(board);
  });
  protected readonly collapsing = computed(() => {
    const finished = this.mine.finished();
    return (
      finished?.result.reason === 'collapsed' && finished !== this.fallen() && !this.calmMotion()
    );
  });
  protected readonly detecting = computed(() => {
    const board = this.board();
    return !!board && detectedCell(board) !== null;
  });
  protected readonly minerals = computed(() => {
    const board = this.board();
    return (board?.minerals ?? []).map((mineral) => ({
      id: `${mineral.x}-${mineral.y}`,
      name: `materials.${mineral.itemId}` as TranslationKey,
      image: mineralArt(mineral.itemId),
      unearthed: isUnearthed(board!, mineral),
    }));
  });
  protected readonly cost = computed(() => this.mine.mine()?.energyCost ?? 0);
  protected readonly regen = computed(() => this.mine.mine()?.energyRegen ?? 0);
  protected readonly maxEnergy = computed(() => this.mine.mine()?.maxEnergy ?? 0);
  protected readonly countdown = computed(() => {
    const seconds = this.mine.secondsToNext();
    const two = (value: number) => String(value).padStart(2, '0');
    return `${two(Math.floor(seconds / 60))}:${two(seconds % 60)}`;
  });
  protected readonly odds = computed(() =>
    this.mine
      .odds()
      // What this pickaxe never finds is only listed once it is known
      .filter((odd) => odd.discovered || odd.percent > 0)
      .map((odd) => ({
        ...odd,
        name: `materials.${odd.itemId}` as TranslationKey,
        image: mineralArt(odd.itemId),
      })),
  );

  constructor() {
    this.mine.show();
    effect(() => {
      if (this.mine.finished()?.result.reason === 'collapsed') {
        untracked(() => this.sound.play('mineCollapse'));
      }
    });
    // Energy that came back while on the page, not the one found on arriving
    let energy: number | null = null;
    effect(() => {
      const current = this.mine.loaded() ? this.mine.energy() : null;
      if (current !== null && energy !== null && current > energy) {
        untracked(() => this.sound.play('energyBack'));
      }
      energy = current;
    });
    effect((onCleanup) => {
      if (this.collapsing()) {
        const finished = this.mine.finished();
        const timer = setTimeout(() => this.fallen.set(finished), COLLAPSE_MS);
        onCleanup(() => clearTimeout(timer));
      }
    });
  }

  /** The energy came back while the tab was away, and another device may have dug */
  protected onVisibilityChange(): void {
    if (this.document.visibilityState === 'visible') {
      void this.mine.load();
    }
  }

  protected retry(): void {
    void this.mine.load();
  }

  protected shortName({ id }: Pickaxe): TranslationKey {
    return `pickaxeMaterials.${id}`;
  }

  protected pickaxeLabel(pickaxe: Pickaxe): string {
    const name = this.language.translate(`pickaxes.${pickaxe.id}`);
    if (!pickaxe.owned) {
      return this.language.translate('mine.lockedPickaxe', { name });
    }
    return pickaxe.id === this.mine.equipped()
      ? this.language.translate('mine.equippedPickaxe', { name })
      : name;
  }

  protected async equip(pickaxe: Pickaxe): Promise<void> {
    if (this.busy() || pickaxe.id === this.mine.equipped()) {
      return;
    }
    this.busy.set(true);
    if (!(await this.mine.equip(pickaxe.id))) {
      this.fail('mine.equipFailed');
    }
    this.busy.set(false);
  }

  protected async start(): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    const outcome = await this.mine.start(this.isPhone() ? 'narrow' : 'wide');
    if (outcome !== 'started') {
      this.fail(outcome === 'noEnergy' ? 'mine.noEnergy' : 'mine.startFailed');
    }
    this.busy.set(false);
  }

  protected async hit(cell: number): Promise<void> {
    if (!(await this.mine.hit(cell))) {
      this.fail('mine.hitFailed');
    }
  }

  protected async confirmLeave(): Promise<void> {
    this.leaving.set(false);
    this.busy.set(true);
    if (!(await this.mine.leave())) {
      this.fail('mine.leaveFailed');
    }
    this.busy.set(false);
  }

  private fail(key: TranslationKey): void {
    this.toasts.error(this.language.translate(key));
  }
}
