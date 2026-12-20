import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Reputation } from '../../models/reputation.model';
import { LanguageService } from '../../services/language.service';
import { SessionStorageService } from '../../services/session-storage.service';
import { ReputationStore } from '../../store/reputation.store';
import { CALM_MOTION, NO_MOTION } from '../reduced-motion';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';
import { formatAmount } from './format-amount';
import { ReputationDialogComponent } from './ReputationDialog/reputation-dialog';

/** How long each animation of the bar lasts, as in its styles */
export const GAIN_MS = 2800;
export const LEVEL_UP_MS = 2400;
/** How long the message of a new level stays after its last animation */
export const TOAST_MS = 4000;

/** One animation of the bar */
type Step = {
  id: number;
  kind: 'gain' | 'up';
  level: number;
  /** Where the fill starts and ends, from 0 to 100 */
  from: number;
  to: number;
  gained: number;
};

/** Where the sparks of a gain fly to */
const SPARKS = [
  [-46, -18],
  [52, -14],
  [-30, 26],
  [40, 30],
  [0, -30],
  [64, 8],
].map(([x, y], index) => ({ x: `${x}px`, y: `${y}px`, delay: `${index * 0.05}s` }));

/** Share of the way to the next level, from 0 to 100; the last level is full */
function percentOf({ points, next }: Reputation): number {
  return next ? Math.min(100, Math.max(0, Math.round((points / next) * 100))) : 100;
}

/**
 * The reputation of the trainer in the title bar, next to the wallet: their level, how far the
 * next one is and how many rewards wait to be claimed. Winning reputation lights the bar up, and
 * each new level is celebrated on its own. Only an account has one, so a visitor sees nothing.
 * Pressing it opens the rewards.
 */
@Component({
  selector: 'app-reputation',
  templateUrl: './reputation.html',
  styleUrls: ['./reputation.scss', './reputation-toast.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, ReputationDialogComponent],
})
export class ReputationComponent {
  private readonly store = inject(ReputationStore);
  private readonly session = inject(SessionStorageService);
  private readonly language = inject(LanguageService);
  private readonly noMotion = inject(NO_MOTION);
  private readonly calm = inject(CALM_MOTION);

  /** Shown once the server has said it, and only with a session */
  protected readonly reputation = computed(() =>
    this.session.token() ? this.store.reputation() : null,
  );
  protected readonly pending = this.store.pending;
  protected readonly open = signal(false);
  private readonly opener = viewChild<ElementRef<HTMLButtonElement>>('opener');

  /** The animation on screen */
  protected readonly step = signal<Step | null>(null);
  /** The level whose message is under the title bar */
  protected readonly toast = signal<number | null>(null);
  /** Sparks and rays are only decoration */
  protected readonly decor = signal(false);
  protected readonly sparks = SPARKS;

  protected readonly bar = computed(() => {
    const current = this.reputation();
    if (!current) {
      return null;
    }
    const language = this.language.language();
    const step = this.step();
    const percent = percentOf(current);
    return {
      level: step?.level ?? current.level,
      from: step?.from ?? percent,
      to: step?.to ?? percent,
      maxed: !current.next,
      points: formatAmount(current.points, language),
      next: formatAmount(current.next, language),
    };
  });

  /** What the bar showed before the last change */
  private previous: Reputation | null = null;
  private queue: Step[] = [];
  private steps = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.store.show();
    effect(() => {
      const current = this.reputation();
      untracked(() => this.follow(current));
    });
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  /** Back to the button, so the keyboard does not lose its place */
  protected close(): void {
    this.open.set(false);
    this.opener()?.nativeElement.focus();
  }

  /** Works out what has to be animated from what changed */
  private follow(current: Reputation | null): void {
    const previous = this.previous;
    this.previous = current;
    // The first answer, or another session: nothing was won
    if (!current || !previous) {
      this.stop();
      return;
    }
    const to = percentOf(current);
    if (current.level > previous.level) {
      // Without motion only the last level is told
      const first = this.noMotion() ? current.level : previous.level + 1;
      for (let level = first; level <= current.level; level++) {
        this.queue.push({
          id: ++this.steps,
          kind: 'up',
          level,
          from: level === previous.level + 1 ? percentOf(previous) : 0,
          to: level === current.level ? to : 0,
          gained: 0,
        });
      }
      if (this.step()?.kind !== 'up') {
        this.next();
      }
    } else if (current.level === previous.level && current.points > previous.points) {
      const running = this.step();
      if (running?.kind === 'up') {
        // The level being told ends where the bar now is
        const last = this.queue.at(-1);
        if (last) {
          last.to = to;
        } else {
          this.step.set({ ...running, to });
        }
        return;
      }
      this.queue = [
        {
          id: ++this.steps,
          kind: 'gain',
          level: current.level,
          from: percentOf(previous),
          to,
          gained: current.points - previous.points,
        },
      ];
      this.next();
    }
  }

  private next(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const step = this.queue.shift() ?? null;
    this.step.set(step);
    if (!step) {
      return;
    }
    this.decor.set(!this.calm());
    if (step.kind === 'up') {
      this.showToast(step.level);
    }
    this.timer = setTimeout(() => this.next(), step.kind === 'up' ? LEVEL_UP_MS : GAIN_MS);
  }

  private showToast(level: number): void {
    this.toast.set(level);
    if (this.toastTimer !== null) {
      clearTimeout(this.toastTimer);
    }
    const left = (this.queue.length + 1) * LEVEL_UP_MS;
    this.toastTimer = setTimeout(() => this.toast.set(null), left + TOAST_MS);
  }

  private stop(): void {
    this.queue = [];
    if (this.timer !== null) {
      clearTimeout(this.timer);
    }
    if (this.toastTimer !== null) {
      clearTimeout(this.toastTimer);
    }
    this.timer = this.toastTimer = null;
    this.step.set(null);
    this.toast.set(null);
  }
}
