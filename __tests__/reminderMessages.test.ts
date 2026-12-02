import { getReminderMessage } from '../src/hooks/reminderMessages';

test('uses the device language, including regional variants', () => {
  expect(getReminderMessage('vi-VN').title).toBe('Thú cưng đang nhớ bạn 🐶');
  expect(getReminderMessage('ja').title).toBe('ペットがあなたを待っています 🐶');
});

test('falls back to English for unsupported or missing languages', () => {
  expect(getReminderMessage('de')).toEqual(getReminderMessage('en'));
  expect(getReminderMessage()).toEqual(getReminderMessage('en'));
});
