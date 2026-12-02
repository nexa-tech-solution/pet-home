jest.mock('@notifee/react-native', () => ({}));
jest.mock('react-native-localize', () => ({ getLocales: () => [] }));
import { nextReminderTime } from '../src/hooks/useDailyReminder';

test('schedules today when before 20:00, tomorrow when at/after', () => {
  const morning = new Date(2026, 0, 1, 9, 0);
  expect(new Date(nextReminderTime(morning))).toEqual(new Date(2026, 0, 1, 20, 0));
  const exact = new Date(2026, 0, 1, 20, 0);
  expect(new Date(nextReminderTime(exact))).toEqual(new Date(2026, 0, 2, 20, 0));
});
