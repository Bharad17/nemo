import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  FadeIn,
  ZoomIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { Nemo } from './Nemo';
import { c, formatMoney, r, s, shadow, t } from '../theme';
import { hapticError, hapticSuccess, tapLight, tapMedium } from '../lib/haptics';
import { useAppStore } from '../store/useAppStore';
import type { Goal } from '../lib/types';

export function Screen({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <SafeAreaView style={[st.screen, style]} edges={['top', 'left', 'right']}>
      {children}
    </SafeAreaView>
  );
}

export function Card({
  children,
  dashed = false,
  style,
}: {
  children: React.ReactNode;
  dashed?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[
        st.card,
        shadow,
        dashed && st.cardDashed,
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function EstimateChip({ label = 'Estimate' }: { label?: string }) {
  return (
    <View style={st.estChip}>
      <Text style={st.estChipTxt}>{label}</Text>
    </View>
  );
}

export function PrimaryButton({
  title,
  onPress,
  loading = false,
  disabled = false,
  style,
}: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={() => {
        if (loading || disabled) return;
        tapMedium();
        onPress();
      }}
      disabled={loading || disabled}
      style={({ pressed }) => [
        st.primaryBtn,
        (disabled || loading) && { opacity: 0.55 },
        pressed && !disabled && !loading && { transform: [{ scale: 0.985 }] },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color="#fff" />
      ) : (
        <Text style={st.primaryTxt}>{title}</Text>
      )}
    </Pressable>
  );
}

export function SecondaryButton({
  title,
  onPress,
  style,
  danger = false,
}: {
  title: string;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  danger?: boolean;
}) {
  return (
    <Pressable
      onPress={() => {
        tapLight();
        onPress();
      }}
      style={({ pressed }) => [
        st.secBtn,
        danger && { borderColor: c.coral, backgroundColor: c.coralSoft },
        pressed && { opacity: 0.85 },
        style,
      ]}
    >
      <Text style={[st.secTxt, danger && { color: c.coral }]}>{title}</Text>
    </Pressable>
  );
}

export function Chip({
  label,
  selected = false,
  disabled = false,
  onPress,
  style,
}: {
  label: string;
  selected?: boolean;
  disabled?: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={() => {
        if (disabled) return;
        tapLight();
        onPress();
      }}
      disabled={disabled}
      style={[st.chip, selected && st.chipSelected, disabled && { opacity: 0.55 }, style]}
    >
      <Text style={[st.chipTxt, selected && st.chipTxtSelected]}>{label}</Text>
    </Pressable>
  );
}

export function SkeletonCard({ height = 96 }: { height?: number }) {
  const reducedMotion = useAppStore((st) => st.reducedMotion);
  const pulse = useSharedValue(0.45);
  useEffect(() => {
    if (reducedMotion) return;
    pulse.value = withRepeat(
      withTiming(0.85, { duration: 900, easing: Easing.inOut(Easing.ease) }),
      -1,
      true
    );
  }, [reducedMotion]);
  const anim = useAnimatedStyle(() => ({ opacity: pulse.value }));
  return <Animated.View style={[st.skeleton, { height }, anim]} />;
}

export function EmptyState({
  title,
  subtitle,
  actionLabel,
  onAction,
}: {
  title: string;
  subtitle: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const reducedMotion = useAppStore((st) => st.reducedMotion);
  return (
    <Card style={st.centerState}>
      <Nemo mood="sleepy" prop="zzz" size={116} reducedMotion={reducedMotion} />
      <Text style={[t.heading, { textAlign: 'center', marginTop: s(2) }]}>{title}</Text>
      <Text style={[t.body, { textAlign: 'center', marginTop: s(1), fontSize: 14 }]}>{subtitle}</Text>
      {actionLabel && onAction ? (
        <PrimaryButton
          title={actionLabel}
          onPress={onAction}
          style={{ marginTop: s(4), paddingHorizontal: s(6) }}
        />
      ) : null}
    </Card>
  );
}

export function ErrorState({
  message,
  onRetry,
  actionLabel = 'Try again',
}: {
  message: string;
  onRetry?: () => void;
  actionLabel?: string;
}) {
  const reducedMotion = useAppStore((st) => st.reducedMotion);
  useEffect(() => {
    hapticError();
  }, [message]);

  return (
    <Card style={st.centerState}>
      <Nemo mood="confused" size={110} reducedMotion={reducedMotion} />
      <Text style={[t.heading, { textAlign: 'center', marginTop: s(2) }]}>Something went sideways</Text>
      <Text style={[t.body, { textAlign: 'center', marginTop: s(1), fontSize: 14 }]}>{message}</Text>
      {onRetry ? (
        <SecondaryButton
          title={actionLabel}
          onPress={onRetry}
          style={{ marginTop: s(4), paddingHorizontal: s(6) }}
        />
      ) : null}
    </Card>
  );
}

export function AnimatedNumber({
  value,
  style,
  signed = false,
}: {
  value: number;
  style?: StyleProp<TextStyle>;
  signed?: boolean;
}) {
  const reducedMotion = useAppStore((st) => st.reducedMotion);
  const [display, setDisplay] = useState(value);
  const hasAnimated = useRef(false);

  useEffect(() => {
    if (reducedMotion || hasAnimated.current) {
      setDisplay(value);
      return;
    }
    hasAnimated.current = true;
    const duration = 520;
    const start = Date.now();
    const from = 0;
    const timer = setInterval(() => {
      const elapsed = Date.now() - start;
      const p = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(from + (value - from) * eased);
      if (p >= 1) {
        setDisplay(value);
        clearInterval(timer);
      }
    }, 50);
    return () => clearInterval(timer);
  }, [value, reducedMotion]);

  return <Text style={[t.num, style]}>{formatMoney(display, { signed })}</Text>;
}

export function GoalCelebrationModal({
  goal,
  onClose,
}: {
  goal: Goal | null;
  onClose: () => void;
}) {
  const reducedMotion = useAppStore((st) => st.reducedMotion);
  useEffect(() => {
    if (goal) {
      hapticSuccess();
      const id = setTimeout(() => hapticSuccess(), 240);
      return () => clearTimeout(id);
    }
  }, [goal]);

  if (!goal) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={st.modalBackdrop}>
        <Animated.View
          entering={reducedMotion ? FadeIn : ZoomIn.springify().damping(12)}
          style={[st.celebrateCard, shadow]}
        >
          <Nemo mood="celebrate" prop="confetti" size={160} reducedMotion={reducedMotion} />
          <Text style={[t.title, { textAlign: 'center', marginTop: s(2) }]}>
            Goal reached!
          </Text>
          <Text style={[t.body, { textAlign: 'center', marginTop: s(1) }]}>
            You hit {formatMoney(goal.target)} for “{goal.title}”. Nemo is doing a happy dance!
          </Text>
          <PrimaryButton
            title="Awesome!"
            onPress={onClose}
            style={{ width: '100%', marginTop: s(5) }}
          />
        </Animated.View>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.cream },
  card: {
    backgroundColor: c.card,
    borderRadius: r.md,
    padding: s(4.5),
    borderWidth: 1,
    borderColor: c.line,
  },
  cardDashed: {
    borderStyle: 'dashed',
    borderColor: c.tealDeep,
    borderWidth: 1.5,
  },
  estChip: {
    backgroundColor: c.mint,
    borderColor: c.tealDeep,
    borderWidth: 1,
    borderStyle: 'dashed',
    paddingHorizontal: s(2),
    paddingVertical: 2,
    borderRadius: r.pill,
    alignSelf: 'flex-start',
  },
  estChipTxt: {
    fontSize: 11,
    fontWeight: '700',
    color: c.tealDeep,
  },
  primaryBtn: {
    backgroundColor: c.tealDeep,
    paddingVertical: s(4),
    paddingHorizontal: s(5),
    borderRadius: r.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryTxt: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  secBtn: {
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.line,
    paddingVertical: s(3.5),
    paddingHorizontal: s(4.5),
    borderRadius: r.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secTxt: {
    color: c.ink,
    fontSize: 15,
    fontWeight: '600',
  },
  chip: {
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.line,
    paddingHorizontal: s(3.5),
    paddingVertical: s(2),
    borderRadius: r.pill,
  },
  chipSelected: {
    backgroundColor: c.mint,
    borderColor: c.tealDeep,
  },
  chipTxt: {
    color: c.ink,
    fontSize: 14,
    fontWeight: '600',
  },
  chipTxtSelected: {
    color: c.tealDeep,
    fontWeight: '700',
  },
  skeleton: {
    backgroundColor: '#EFEAE1',
    borderRadius: r.md,
    width: '100%',
  },
  centerState: {
    alignItems: 'center',
    paddingVertical: s(7),
    paddingHorizontal: s(5),
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 49, 43, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: s(6),
  },
  celebrateCard: {
    backgroundColor: c.cream,
    borderRadius: r.lg,
    padding: s(6),
    width: '100%',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: c.line,
  },
});
