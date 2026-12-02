import { useEffect } from 'react';
import { AppState } from 'react-native';
import { getLocales } from 'react-native-localize';
import { getReminderMessage } from './reminderMessages';
import notifee, {
  AuthorizationStatus,
  RepeatFrequency,
  TriggerType,
} from '@notifee/react-native';

const CHANNEL_ID = 'reminders';
// Fixed id: rescheduling on every launch replaces the reminder instead of stacking copies.
const REMINDER_ID = 'daily-pet-reminder';
const REMINDER_HOUR = 20;

/** Next occurrence of REMINDER_HOUR:00 local time, strictly in the future. */
export const nextReminderTime = (now = new Date()) => {
  const next = new Date(now);
  next.setHours(REMINDER_HOUR, 0, 0, 0);
  if (next.getTime() <= now.getTime()) {
    next.setDate(next.getDate() + 1);
  }
  return next.getTime();
};

/** Asks for notification permission on mount, then schedules a daily local reminder. */
export const useDailyReminder = () => {
  useEffect(() => {
    let disposed = false;
    const schedule = async (requestPermission: boolean) => {
      const { authorizationStatus } = await (requestPermission
        ? notifee.requestPermission()
        : notifee.getNotificationSettings());
      if (authorizationStatus < AuthorizationStatus.AUTHORIZED) {
        return;
      }
      const channelId = await notifee.createChannel({
        id: CHANNEL_ID,
        name: 'Reminders',
      });
      if (disposed) {
        return;
      }
      const message = getReminderMessage(getLocales()[0]?.languageCode);
      await notifee.createTriggerNotification(
        {
          id: REMINDER_ID,
          ...message,
          ios: {
            sound: 'default',
            foregroundPresentationOptions: {
              banner: true,
              list: true,
              sound: true,
              badge: false,
            },
          },
          android: { channelId, pressAction: { id: 'default' } },
        },
        {
          type: TriggerType.TIMESTAMP,
          timestamp: nextReminderTime(),
          repeatFrequency: RepeatFrequency.DAILY,
        },
      );
    };
    const onError = (error: unknown) => {
      // Best-effort: a failed reminder must never stop the app from rendering.
      console.warn('[notifications] failed to schedule reminder', error);
    };
    void schedule(true).catch(onError);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        void schedule(false).catch(onError);
      }
    });
    return () => {
      disposed = true;
      subscription.remove();
    };
  }, []);
};
