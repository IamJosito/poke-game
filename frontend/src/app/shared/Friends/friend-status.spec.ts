import { TestBed } from '@angular/core/testing';
import { Friend } from '../../models/friend.model';
import { LanguageService } from '../../services/language.service';
import { BROCK, DAWN } from '../../testing/friends';
import { friendStatus } from './friend-status';

describe('friendStatus', () => {
  // In the time of the device, as «yesterday» is
  const NOW = new Date(2026, 11, 22, 0, 30).getTime();
  const status = (friend: Friend, now = NOW) => {
    const language = TestBed.inject(LanguageService);
    return friendStatus(friend, now, (key, params) => language.translate(key, params));
  };
  const seen = (...at: [number, number, number, number, number]) =>
    status({ ...DAWN, lastSeen: new Date(...at).toISOString() });

  it('says what a friend who is online is doing', () => {
    const activities = ['battle', 'circle', 'memory', 'reflex', 'story', null] as const;
    expect(activities.map((activity) => status({ ...BROCK, activity }))).toMatchSnapshot();
    // Whatever else is known
    expect(status({ ...BROCK, lastSeen: '2026-12-01T10:00:00Z' })).toBe('Online');
  });

  it('says when a friend was last connected', () => {
    expect({
      'the clock is behind': seen(2026, 11, 22, 0, 40),
      'just now': seen(2026, 11, 22, 0, 30),
      '5 minutes': seen(2026, 11, 22, 0, 25),
      '59 minutes, the day before': seen(2026, 11, 21, 23, 31),
      'one hour': seen(2026, 11, 21, 23, 30),
      '23 hours': seen(2026, 11, 21, 1, 30),
      'one day': seen(2026, 11, 21, 0, 30),
      '25 hours and two nights': seen(2026, 11, 20, 23, 30),
      '30 days': seen(2026, 10, 22, 0, 30),
      '31 days': seen(2026, 10, 21, 0, 30),
    }).toMatchSnapshot();
    // Almost two days, but one night
    const late = new Date(2026, 11, 22, 23, 50).getTime();
    const lastSeen = new Date(2026, 11, 21, 0, 5).toISOString();
    expect(status({ ...DAWN, lastSeen }, late)).toBe('Last online yesterday');
  });

  it('only says that they are offline when they hide it or it is not known', () => {
    expect(status({ ...DAWN, lastSeen: null })).toBe('Offline');
    expect(status(DAWN)).toBe('Offline');
  });
});
