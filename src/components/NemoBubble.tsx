import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Nemo, type Mood, type NemoProp } from './Nemo';
import { c, r, s, shadow, t } from '../theme';
import { useAppStore } from '../store/useAppStore';

interface NemoBubbleProps {
  message: string;
  mood?: Mood;
  prop?: NemoProp;
  size?: number;
  wave?: boolean;
  lookX?: number;
  lookY?: number;
  typewriter?: boolean;
  badge?: string;
  onPressBubble?: () => void;
}

export function NemoBubble({
  message,
  mood = 'happy',
  prop = 'none',
  size = 84,
  wave = false,
  lookX = 0,
  lookY = 0,
  typewriter = true,
  badge,
  onPressBubble,
}: NemoBubbleProps) {
  const reducedMotion = useAppStore((st) => st.reducedMotion);
  const [shown, setShown] = useState(typewriter && !reducedMotion ? '' : message);

  useEffect(() => {
    if (!typewriter || reducedMotion) {
      setShown(message);
      return;
    }
    setShown('');
    let idx = 0;
    const step = Math.max(1, Math.ceil(message.length / 20));
    const timer = setInterval(() => {
      idx += step;
      if (idx >= message.length) {
        setShown(message);
        clearInterval(timer);
      } else {
        setShown(message.slice(0, idx));
      }
    }, 35);
    return () => clearInterval(timer);
  }, [message, typewriter, reducedMotion]);

  const handlePress = () => {
    if (shown.length < message.length) {
      setShown(message);
    }
    onPressBubble?.();
  };

  return (
    <View style={st.row}>
      <View style={st.avatarWrap}>
        <Nemo
          mood={mood}
          prop={prop}
          size={size}
          wave={wave}
          lookX={lookX}
          lookY={lookY}
          reducedMotion={reducedMotion}
        />
      </View>
      <Pressable onPress={handlePress} style={[st.bubble, shadow]}>
        <View style={st.tail} />
        {badge ? (
          <View style={st.badge}>
            <Text style={st.badgeTxt}>{badge}</Text>
          </View>
        ) : null}
        <Text style={[t.body, st.txt]}>{shown}</Text>
      </Pressable>
    </View>
  );
}

const st = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: s(3),
  },
  avatarWrap: {
    flexShrink: 0,
  },
  bubble: {
    flex: 1,
    backgroundColor: c.card,
    borderRadius: r.md,
    borderWidth: 1,
    borderColor: c.line,
    paddingHorizontal: s(4),
    paddingVertical: s(3),
    position: 'relative',
  },
  tail: {
    position: 'absolute',
    left: -7,
    top: '45%',
    width: 12,
    height: 12,
    backgroundColor: c.card,
    borderLeftWidth: 1,
    borderBottomWidth: 1,
    borderColor: c.line,
    transform: [{ rotate: '45deg' }],
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: c.mint,
    paddingHorizontal: s(2),
    paddingVertical: 2,
    borderRadius: r.pill,
    marginBottom: s(1),
  },
  badgeTxt: {
    fontSize: 11,
    fontWeight: '700',
    color: c.tealDeep,
  },
  txt: {
    color: c.ink,
    fontSize: 15,
    lineHeight: 21,
  },
});
