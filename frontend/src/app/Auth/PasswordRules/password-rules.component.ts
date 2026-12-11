import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { MIN_PASSWORD_LENGTH, PASSWORD_RULES } from '../auth-validators';

/** What a new password needs, ticked while `password` is typed */
@Component({
  selector: 'app-password-rules',
  template: `
    <ul class="mt-1 flex flex-col gap-0.5" data-testid="password-rules">
      @for (rule of rules(); track rule.id) {
        <li class="auth-rule" [attr.data-met]="rule.met">
          <span aria-hidden="true" class="w-4 text-center font-bold">{{
            rule.met ? '✓' : '○'
          }}</span>
          {{ rule.label | translate: { min: minPasswordLength } }}
          <span class="sr-only">{{
            (rule.met ? 'auth.ruleMet' : 'auth.ruleNotMet') | translate
          }}</span>
        </li>
      }
    </ul>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
})
export class PasswordRulesComponent {
  readonly password = input.required<string>();

  protected readonly minPasswordLength = MIN_PASSWORD_LENGTH;
  protected readonly rules = computed(() =>
    PASSWORD_RULES.map((rule) => ({ ...rule, met: rule.test(this.password()) })),
  );
}
