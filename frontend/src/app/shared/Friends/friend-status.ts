import { arcadeGameName } from '../../Arcade/arcade-games';
import { TranslationKey, TranslationParams } from '../../i18n/translations';
import { Friend } from '../../models/friend.model';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** From then on it only says that it was long ago */
const MAX_DAYS = 30;

type Translate = (key: TranslationKey, params?: TranslationParams) => string;

/** Nights between two moments, in the time of the device: yesterday is one, whatever the hour */
function nightsBetween(from: Date, to: Date): number {
  const day = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return (day(to) - day(from)) / DAY;
}

function lastSeenText(lastSeen: string, now: number, translate: Translate): string {
  const seen = new Date(lastSeen);
  // The clock of the device may be behind the one of the server
  const elapsed = Math.max(0, now - seen.getTime());
  if (elapsed < HOUR) {
    const count = Math.max(1, Math.floor(elapsed / MINUTE));
    return translate('friends.lastSeenMinutes', { count });
  }
  if (elapsed < DAY) {
    return translate('friends.lastSeenHours', { count: Math.floor(elapsed / HOUR) });
  }
  const days = nightsBetween(seen, new Date(now));
  if (days <= 1) {
    return translate('friends.lastSeenYesterday');
  }
  return days > MAX_DAYS
    ? translate('friends.lastSeenLongAgo')
    : translate('friends.lastSeenDays', { count: days });
}

/** What a friend is doing or, when offline, when they were last connected at `now`, if they show it. */
export function friendStatus(
  { online, activity, lastSeen }: Friend,
  now: number,
  translate: Translate,
): string {
  if (!online) {
    return lastSeen ? lastSeenText(lastSeen, now, translate) : translate('friends.offline');
  }
  switch (activity) {
    case 'battle':
      return translate('friends.inBattle');
    case 'circle':
    case 'memory':
    case 'reflex':
      return translate('friends.playing', { game: translate(arcadeGameName(activity)) });
    case 'story':
      return translate('friends.inStory');
    default:
      return translate('friends.online');
  }
}
