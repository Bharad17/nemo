import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { formatMoney } from '../theme';
import type { NotificationPrefs } from './types';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export async function ensureNotificationChannel() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('nemo-reminders', {
      name: 'Nemo Reminders',
      importance: Notifications.AndroidImportance.DEFAULT,
    }).catch(() => {});
  }
}

export async function hasNotificationPermission(): Promise<boolean> {
  const { status } = await Notifications.getPermissionsAsync();
  return status === 'granted';
}

export async function requestNotificationPermission(): Promise<boolean> {
  await ensureNotificationChannel();
  const existing = await Notifications.getPermissionsAsync();
  if (existing.status === 'granted') return true;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.status === 'granted';
}

export async function syncScheduledReminders(prefs: NotificationPrefs): Promise<void> {
  try {
    const granted = await hasNotificationPermission();
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (!granted) return;

    await ensureNotificationChannel();

    if (prefs.budget_reminder) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'New month, fresh budgets',
          body: 'Review your monthly budgets with Nemo to stay on track.',
          data: { route: '/(tabs)/money?segment=budgets' },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.MONTHLY,
          day: 1,
          hour: 9,
          minute: 0,
        },
      });
    }

    if (prefs.goal_reminder) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Weekly savings check-in',
          body: 'See how close your savings goals are today.',
          data: { route: '/(tabs)/money?segment=goals' },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
          weekday: 1,
          hour: 10,
          minute: 0,
        },
      });
    }

    if (prefs.monthly_summary) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Your monthly summary is ready',
          body: 'Tap to check your top spending insights with Nemo.',
          data: { route: '/(tabs)/insights' },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.MONTHLY,
          day: 28,
          hour: 18,
          minute: 0,
        },
      });
    }
  } catch {
    // Ignore scheduling errors on unsupported runtimes
  }
}

export async function triggerSpendAlertNotification(
  category: string,
  spent: number,
  budget: number,
  enabled: boolean
): Promise<void> {
  if (!enabled || budget <= 0) return;
  const pct = Math.round((spent / budget) * 100);
  if (pct < 90) return;
  try {
    const granted = await hasNotificationPermission();
    if (!granted) return;
    await ensureNotificationChannel();
    const label = category === 'overall' ? 'Overall budget' : `${category} budget`;
    const over = spent > budget;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: over ? `${label} exceeded` : `${label} at ${pct}%`,
        body: over
          ? `You've spent ${formatMoney(spent)} of your ${formatMoney(budget)} budget.`
          : `${formatMoney(budget - spent)} remaining in your ${label.toLowerCase()}.`,
        data: { route: `/(tabs)/money?segment=budgets&category=${encodeURIComponent(category)}` },
      },
      trigger: null,
    });
  } catch {
    // Ignore in unsupported environments
  }
}
