import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, { FadeIn, FadeInDown, ZoomIn } from 'react-native-reanimated';
import { Nemo } from '../src/components/Nemo';
import { c, r, s, t } from '../src/theme';
import { hapticSuccess, tapLight } from '../src/lib/haptics';
import { useAppStore } from '../src/store/useAppStore';

export default function Splash() {
  const router = useRouter();
  const initialized = useAppStore((st) => st.initialized);
  const session = useAppStore((st) => st.session);
  const profile = useAppStore((st) => st.profile);
  const reducedMotion = useAppStore((st) => st.reducedMotion);
  const [wave, setWave] = useState(true);

  useEffect(() => {
    hapticSuccess();
    const id = setTimeout(() => setWave(false), 3200);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    if (!initialized) return;
    if (session) {
      if (profile?.onboarded) {
        router.replace('/(tabs)');
      } else {
        router.replace('/onboarding');
      }
    }
  }, [initialized, session, profile?.onboarded]);

  const go = (to: string) => {
    tapLight();
    router.push(to as any);
  };

  if (!initialized || session) {
    return (
      <View style={st.root}>
        <View style={st.glow} />
        <Nemo size={200} mood="happy" wave={wave} reducedMotion={reducedMotion} />
        <ActivityIndicator color={c.tealDeep} style={{ marginTop: s(4) }} />
      </View>
    );
  }

  return (
    <View style={st.root}>
      <View style={st.glow} />
      <Animated.View
        entering={reducedMotion ? FadeIn : ZoomIn.springify().damping(9).delay(150)}
        style={st.hero}
      >
        <Nemo size={240} mood="happy" wave={wave} reducedMotion={reducedMotion} />
      </Animated.View>
      <Animated.View
        entering={reducedMotion ? FadeIn : FadeInDown.delay(550).duration(450)}
        style={st.copy}
      >
        <Text style={t.display}>Hi, I’m Nemo.</Text>
        <Text style={[t.body, { textAlign: 'center', marginTop: s(2) }]}>
          I read your paycheck, track where it goes, and help you decide what’s safe to spend and save.
        </Text>
      </Animated.View>
      <Animated.View entering={FadeIn.delay(reducedMotion ? 0 : 900)} style={st.actions}>
        <Pressable style={st.primary} onPress={() => go('/signup')}>
          <Text style={st.primaryTxt}>Create my account</Text>
        </Pressable>
        <Pressable style={st.ghost} onPress={() => go('/login')}>
          <Text style={st.ghostTxt}>I already have an account</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const st = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: c.cream,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: s(6),
  },
  glow: {
    position: 'absolute',
    top: '14%',
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: c.mint,
    opacity: 0.9,
  },
  hero: { marginBottom: s(6) },
  copy: { alignItems: 'center', marginBottom: s(14) },
  actions: { position: 'absolute', bottom: s(12), left: s(6), right: s(6), gap: s(3) },
  primary: {
    backgroundColor: c.tealDeep,
    paddingVertical: s(4.5),
    borderRadius: r.pill,
    alignItems: 'center',
  },
  primaryTxt: { color: '#fff', fontSize: 17, fontWeight: '700' },
  ghost: { paddingVertical: s(3), alignItems: 'center' },
  ghostTxt: { color: c.ink, fontSize: 15, fontWeight: '600' },
});
