import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';
import { TOAST_DURATION_MS, ToastService } from './toast.service';

/**
 * The notices of `ToastService`, over any page at the top right. A bar at the foot shows the time
 * left; with reduced motion it stays still.
 */
@Component({
  selector: 'app-toasts',
  template: `
    <div
      class="pointer-events-none fixed right-2 top-2 z-[60] flex w-[min(20rem,calc(100vw-1rem))] flex-col gap-2"
      aria-live="polite"
      role="status"
    >
      @for (toast of toastService.toasts(); track toast.id) {
        <button
          type="button"
          class="toast pointer-events-auto"
          [class.toast--error]="!toast.ok"
          [attr.data-toast]="toast.ok ? 'ok' : 'error'"
          (click)="toastService.dismiss(toast.id)"
        >
          <span class="flex items-start gap-2.5 px-3 py-2.5">
            <span aria-hidden="true" class="toast-icon">{{ toast.ok ? '✓' : '✕' }}</span>
            <span class="flex flex-col gap-0.5">
              <strong class="text-sm">{{
                (toast.ok ? 'toast.done' : 'toast.failed') | translate
              }}</strong>
              <span class="text-[13px]">{{ toast.message }}</span>
            </span>
          </span>
          <span
            aria-hidden="true"
            class="toast-bar"
            [style.animation-duration.ms]="duration"
          ></span>
        </button>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
})
export class ToastsComponent {
  protected readonly toastService = inject(ToastService);
  protected readonly duration = TOAST_DURATION_MS;
}
