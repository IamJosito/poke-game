import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { PgIconComponent } from '../../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { MIN_PASSWORD_LENGTH, PASSWORD_RULES } from '../auth-validators';

/** What a new password needs, ticked while `password` is typed */
@Component({
  selector: 'app-password-rules',
  template: `
    <div class="pg-well flex flex-col gap-[5px] text-[13px] font-bold" data-testid="password-rules">
      @for (rule of rules(); track rule.id) {
        <span
          class="flex items-center gap-1.5"
          [style.color]="rule.met ? '#127a3f' : 'var(--ink2)'"
          [attr.data-met]="rule.met"
        >
          <app-pg-icon
            class="[&_svg]:[stroke-width:3]"
            [name]="rule.met ? 'check' : 'clock'"
            [size]="16"
          />
          {{ rule.label | translate: { min: minPasswordLength } }}
          <span class="sr-only">{{
            (rule.met ? 'auth.ruleMet' : 'auth.ruleNotMet') | translate
          }}</span>
        </span>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, PgIconComponent],
})
export class PasswordRulesComponent {
  readonly password = input.required<string>();

  protected readonly minPasswordLength = MIN_PASSWORD_LENGTH;
  protected readonly rules = computed(() =>
    PASSWORD_RULES.map((rule) => ({ ...rule, met: rule.test(this.password()) })),
  );
}
