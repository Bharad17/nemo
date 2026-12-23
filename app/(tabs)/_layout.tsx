import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Nemo } from '../../src/components/Nemo';
import { c, shadow } from '../../src/theme';
import { tapLight } from '../../src/lib/haptics';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: String(c.tealDeep),
        tabBarInactiveTintColor: String(c.muted),
        tabBarStyle: st.bar,
        tabBarLabelStyle: st.label,
      }}
      screenListeners={{
        tabPress: () => {
          tapLight();
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="home-outline" size={size} color={String(color ?? c.muted)} />
          ),
        }}
      />
      <Tabs.Screen
        name="money"
        options={{
          title: 'Money',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="wallet-outline" size={size} color={String(color ?? c.muted)} />
          ),
        }}
      />
      <Tabs.Screen
        name="nemo"
        options={{
          title: 'Nemo',
          tabBarIcon: ({ focused }) => (
            <View style={[st.nemoBtn, focused && st.nemoBtnFocused, shadow]}>
              <Nemo size={42} mood="happy" reducedMotion />
            </View>
          ),
          tabBarLabelStyle: [st.label, { color: String(c.tealDeep), fontWeight: '700' }],
        }}
      />
      <Tabs.Screen
        name="insights"
        options={{
          title: 'Insights',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="sparkles-outline" size={size} color={String(color ?? c.muted)} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="settings-outline" size={size} color={String(color ?? c.muted)} />
          ),
        }}
      />
    </Tabs>
  );
}

const st = StyleSheet.create({
  bar: {
    backgroundColor: c.card,
    borderTopColor: c.line,
    borderTopWidth: 1,
    height: 68,
    paddingBottom: 8,
    paddingTop: 6,
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
  },
  nemoBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: c.mint,
    borderWidth: 2,
    borderColor: c.teal,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -20,
  },
  nemoBtnFocused: {
    borderColor: c.tealDeep,
    backgroundColor: '#CCF7ED',
  },
});
