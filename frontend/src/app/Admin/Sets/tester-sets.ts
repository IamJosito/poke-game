import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { TesterApplyResult, TesterSet } from '../../models/admin.model';
import { AdminService } from '../../services/admin.service';
import { LanguageService } from '../../services/language.service';
import { ToastService } from '../../shared/Toast/toast.service';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { UsesRingComponent } from '../../shared/UsesRing/uses-ring';
import { SoundService } from '../../sound/sound.service';
import { AuthStore } from '../../store/auth.store';
import { PokemonStore } from '../../store/pokemon.store';
import { injectReloadOwnAccount, setErrorKey, shortList } from '../admin-account';

const MINUTE_MS = 60_000;

/** The longest `setTimeout` can wait */
const LONGEST_WAIT = 2_147_483_647;

/**
 * The saved batches as a TESTER sees them: a card each, with what is left of its uses and the
 * button to apply it to their own account. The list is only asked for again when a period ends.
 */
@Component({
  selector: 'app-tester-sets',
  templateUrl: './tester-sets.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, UsesRingComponent],
})
export class TesterSetsComponent {
  private readonly service = inject(AdminService);
  private readonly toasts = inject(ToastService);
  private readonly languageService = inject(LanguageService);
  private readonly authStore = inject(AuthStore);
  private readonly pokemonStore = inject(PokemonStore);
  private readonly sound = inject(SoundService);
  private readonly reloadOwn = injectReloadOwnAccount();

  /** `null` until the API answers */
  protected readonly sets = signal<readonly TesterSet[] | null>(null);
  protected readonly failed = signal(false);
  protected readonly busy = signal(false);
  /** How far ahead the clock of the server is, in milliseconds */
  protected readonly offset = signal(0);
  /** The time of this browser, moved on each minute for what is left to wait */
  private readonly time = signal(Date.now());
  protected readonly cards = computed(() =>
    (this.sets() ?? []).map((set) => ({ set, status: this.status(set) })),
  );

  private timer: ReturnType<typeof setTimeout> | undefined;
  private destroyed = false;

  constructor() {
    const clock = setInterval(() => this.time.set(Date.now()), MINUTE_MS);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(clock);
      this.destroyed = true;
      clearTimeout(this.timer);
    });
    void this.load();
  }

  protected async load(): Promise<void> {
    this.failed.set(false);
    try {
      const { now, sets } = await firstValueFrom(this.service.testerSets());
      this.sets.set(sets);
      this.sync(now);
    } catch (error) {
      this.failed.set(true);
      this.checkRole(error);
    }
  }

  protected async apply(set: TesterSet): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    try {
      this.applied(await firstValueFrom(this.service.applyTesterSet(set.id)));
    } catch (error) {
      this.refused(error);
    } finally {
      this.busy.set(false);
    }
  }

  private applied(response: TesterApplyResult): void {
    const { set } = response;
    this.sets.update((sets) => sets?.map((old) => (old.id === set.id ? set : old)) ?? null);
    this.sync(response.now);
    this.reloadOwn();
    if (!response.resources.some(({ applied }) => applied > 0)) {
      const name = this.authStore.user()?.username ?? '';
      this.toasts.error(this.languageService.translate('adminResources.batchNothing', { name }));
      return;
    }
    const short = shortList(response, this.languageService, this.pokemonStore.pokemons());
    const message = this.languageService.translate('adminSets.applied', { name: set.name });
    this.toasts.success(
      short
        ? `${message}. ${this.languageService.translate('adminResources.batchShort', { list: short })}`
        : message,
    );
    this.sound.play('purchase');
  }

  /** A refusal is told in a red notice; what changed in the sets is asked for again */
  private refused(error: unknown): void {
    const key = setErrorKey(error);
    this.toasts.error(this.languageService.translate(key));
    if (key !== 'adminSets.failed') {
      void this.load();
    }
    this.checkRole(error);
  }

  /** What is left of the uses of a set, or how long until they come back */
  private status({ usesLeft, limit, resetsAt }: TesterSet): string {
    const translate = this.languageService.translate.bind(this.languageService);
    if (usesLeft) {
      if (limit.uses === 1) {
        return translate('usesRing.one');
      }
      return translate(usesLeft === 1 ? 'testerSets.oneLeft' : 'testerSets.manyLeft', {
        count: usesLeft,
        total: limit.uses,
      });
    }
    if (!resetsAt) {
      return translate('testerSets.noUsesButton');
    }
    const minutes = Math.max(
      1,
      Math.ceil((Date.parse(resetsAt) - this.time() - this.offset()) / MINUTE_MS),
    );
    const time =
      minutes > 24 * 60
        ? `${Math.ceil(minutes / (24 * 60))} d`
        : minutes > 60
          ? `${Math.ceil(minutes / 60)} h`
          : `${minutes} min`;
    return translate('testerSets.backIn', { time });
  }

  /** Not a TESTER any more: the refreshed user takes them out of the panel */
  private checkRole(error: unknown): void {
    if (error instanceof HttpErrorResponse && error.status === 403) {
      void this.authStore.refresh();
    }
  }

  private sync(now: string): void {
    this.offset.set(Date.parse(now) - Date.now());
    this.schedule(Date.parse(now));
  }

  /** Waits for the first period to end, or set to expire, to ask for the list again */
  private schedule(now: number): void {
    clearTimeout(this.timer);
    const ends = (this.sets() ?? [])
      .flatMap(({ resetsAt, expiresAt }) => [resetsAt, expiresAt])
      .flatMap((end) => (end && Date.parse(end) > now ? [Date.parse(end)] : []));
    if (!ends.length || this.destroyed) {
      return;
    }
    const next = Math.min(...ends);
    this.timer = setTimeout(
      () => {
        const time = Date.now() + this.offset();
        if (time >= next) {
          void this.load();
        } else {
          this.schedule(time);
        }
      },
      Math.min(next - now, LONGEST_WAIT),
    );
  }
}
