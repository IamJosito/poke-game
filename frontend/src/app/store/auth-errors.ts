import { HttpErrorResponse } from '@angular/common/http';
import { TranslationKey } from '../i18n/translations';

/** Messages of the API, which only answers in English */
const API_ERRORS: Record<string, TranslationKey> = {
  'username must have 3 to 30 letters, digits or underscores': 'errors.usernameRules',
  'email is not valid': 'errors.invalidEmail',
  'password must have at least 8 characters': 'errors.passwordTooShort',
  'password must have an uppercase and a lowercase letter': 'errors.passwordCase',
  'password must not exceed 72 bytes': 'errors.passwordTooLong',
  'username already in use': 'errors.usernameTaken',
  'code is not valid': 'errors.invalidCode',
  'code has expired': 'errors.codeExpired',
  'too many attempts, ask for a new code': 'errors.tooManyCodeAttempts',
  'wait before asking for another code': 'errors.waitForCode',
  'too many codes asked for, try again later': 'errors.tooManyCodes',
  'too many login attempts, try again later': 'errors.tooManyLogins',
  'daily email limit reached, try again tomorrow': 'errors.emailQuota',
  'complete the previous step first': 'errors.wrongStep',
  'current password is not valid': 'errors.wrongPassword',
  'too many wrong passwords, try again later': 'errors.tooManyPasswords',
  'email does not match the account': 'errors.emailMismatch',
  'email does not match': 'errors.emailMismatch',
  'new email is the current one': 'errors.sameEmail',
  'email already in use': 'errors.emailTaken',
};

const STATUS_ERRORS: Partial<Record<number, TranslationKey>> = {
  0: 'errors.offline',
  400: 'errors.checkForm',
  401: 'errors.invalidCredentials',
  403: 'errors.wrongPassword',
  409: 'errors.alreadyInUse',
  410: 'errors.codeExpired',
  429: 'errors.tooManyRequests',
  503: 'errors.emailFailed',
};

export function authErrorKey(error: unknown): TranslationKey {
  if (!(error instanceof HttpErrorResponse)) {
    return 'errors.unknown';
  }
  return API_ERRORS[error.error?.error] ?? STATUS_ERRORS[error.status] ?? 'errors.unknown';
}

/** Seconds the API asks to wait before trying again, if it says */
export function retryAfterSeconds(error: unknown): number | null {
  const seconds = error instanceof HttpErrorResponse ? error.error?.retryAfterSeconds : null;
  return typeof seconds === 'number' ? seconds : null;
}
