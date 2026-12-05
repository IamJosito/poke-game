import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/** The same rules the API applies on register */
export const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,30}$/;
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_EMAIL_LENGTH = 254;
/** bcrypt only reads the first 72 bytes of a password */
export const MAX_PASSWORD_BYTES = 72;

export const maxPasswordBytes: ValidatorFn = (control: AbstractControl): ValidationErrors | null =>
  new TextEncoder().encode(control.value ?? '').length > MAX_PASSWORD_BYTES
    ? { maxBytes: true }
    : null;

/** Set on the form group: `password` and `confirmPassword` must be equal */
export const passwordsMatch: ValidatorFn = (group: AbstractControl): ValidationErrors | null =>
  group.get('password')?.value === group.get('confirmPassword')?.value
    ? null
    : { passwordsMismatch: true };
