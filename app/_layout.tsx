import React, { useEffect } from 'react';
import { Stack, useRouter } from 'expo-router';
import { Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import { useAppStore } from '../src/store/useAppStore';
import { GoalCelebrationModal } from '../src/components/UI';

export default function Layout() {
  const router = useRouter();
  const bootstrap = useAppStore((st) => st.bootstrap);
  const celebratingGoal = useAppStore((st) => st.celebratingGoal);
  const setCelebratingGoal = useAppStore((st) => st.setCelebratingGoal);

  useEffect(() => {
    bootstrap();
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const route = response.notification.request.content.data?.route;
      if (typeof route === 'string' && route.startsWith('/')) {
        router.push(route as any);
      }
    });
    return () => sub.remove();
  }, []);

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: '#FFFCF8' },
          // Android's native stack fade can stall on a blank frame when a
          // screen opens a native modal immediately after navigation.
          animation: Platform.OS === 'android' ? 'none' : 'fade',
        }}
      />
      <GoalCelebrationModal
        goal={celebratingGoal}
        onClose={() => setCelebratingGoal(null)}
      />
    </>
  );
}
