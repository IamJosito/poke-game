import { TranslationKey } from '../../i18n/translations';
import { LimitReset, SetLimit } from '../../models/admin.model';
import { LanguageService } from '../../services/language.service';

/** The limit of a set that has none chosen yet, which is what the API gives it */
export const DEFAULT_LIMIT: SetLimit = { uses: 5, reset: 'DAILY' };
/** The most uses, and the most hours, days or weeks between two resets */
export const LIMIT_MAX = 99;

type PeriodReset = Exclude<LimitReset, 'DAILY' | 'DATES'>;

const PERIODS: Record<PeriodReset, { one: TranslationKey; many: TranslationKey }> = {
  HOURS: { one: 'setLimit.hour', many: 'setLimit.manyHours' },
  DAYS: { one: 'setLimit.day', many: 'setLimit.manyDays' },
  WEEKS: { one: 'setLimit.week', many: 'setLimit.manyWeeks' },
};

/** Whether the uses come back every so many hours, days or weeks from the first one */
export function isPeriodReset(reset: LimitReset): reset is PeriodReset {
  return reset in PERIODS;
}

/** Between dates, both have to be chosen */
export function isLimitComplete({ reset, from, to }: SetLimit): boolean {
  return reset !== 'DATES' || (!!from && !!to);
}

/** Only the fields of its kind of reset, which is all the API takes */
export function cleanLimit({ uses, reset, every, from, to }: SetLimit): SetLimit {
  if (isPeriodReset(reset)) {
    return { uses, reset, every: every ?? 1 };
  }
  return reset === 'DATES' ? { uses, reset, from, to } : { uses, reset };
}

/** A `YYYY-MM-DD` day as it is written in the language, without moving it to the local time */
export function formatDay(day: string, language: LanguageService): string {
  return new Intl.DateTimeFormat(language.language(), {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(new Date(`${day}T00:00:00Z`));
}

/** `hour`, `3 days`... */
export function periodText(reset: PeriodReset, every: number, language: LanguageService): string {
  const keys = PERIODS[reset];
  return language.translate(every === 1 ? keys.one : keys.many, { count: every });
}

/** A sentence that sums a limit up */
export function limitPhrase(limit: SetLimit, language: LanguageService): string {
  const uses = language.translate(limit.uses === 1 ? 'setLimit.oneUse' : 'setLimit.manyUses', {
    count: limit.uses,
  });
  if (isPeriodReset(limit.reset)) {
    const period = periodText(limit.reset, limit.every ?? 1, language);
    return language.translate('setLimit.periodPhrase', { uses, period });
  }
  if (limit.reset === 'DAILY') {
    return language.translate('setLimit.dailyPhrase', { uses });
  }
  if (!limit.from || !limit.to) {
    return language.translate('setLimit.chooseDates');
  }
  return language.translate('setLimit.datesPhrase', {
    uses,
    from: formatDay(limit.from, language),
    to: formatDay(limit.to, language),
  });
}
