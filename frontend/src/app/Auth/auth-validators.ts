import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';
import { TranslationKey } from '../i18n/translations';

/** The same rules the API applies on register */
export const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,30}$/;
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_EMAIL_LENGTH = 254;
/** bcrypt only reads the first 72 bytes of a password */
export const MAX_PASSWORD_BYTES = 72;
/** The emailed codes are six digits */
export const CODE_PATTERN = /^\d{6}$/;

export type PasswordRule = {
  id: 'length' | 'uppercase' | 'lowercase';
  label: TranslationKey;
  test: (password: string) => boolean;
};

/** What a new password needs, listed under the field and ticked while typing */
export const PASSWORD_RULES: readonly PasswordRule[] = [
  {
    id: 'length',
    label: 'auth.ruleLength',
    test: (password) => password.length >= MIN_PASSWORD_LENGTH,
  },
  { id: 'uppercase', label: 'auth.ruleUppercase', test: (password) => /\p{Lu}/u.test(password) },
  { id: 'lowercase', label: 'auth.ruleLowercase', test: (password) => /\p{Ll}/u.test(password) },
];

export const passwordRules: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const password: string = control.value ?? '';
  return PASSWORD_RULES.every((rule) => rule.test(password)) ? null : { passwordRules: true };
};

export const maxPasswordBytes: ValidatorFn = (control: AbstractControl): ValidationErrors | null =>
  new TextEncoder().encode(control.value ?? '').length > MAX_PASSWORD_BYTES
    ? { maxBytes: true }
    : null;

/** Set on the form group: `password` and `confirmPassword` must be equal */
export const passwordsMatch: ValidatorFn = (group: AbstractControl): ValidationErrors | null =>
  group.get('password')?.value === group.get('confirmPassword')?.value
    ? null
    : { passwordsMismatch: true };
