import React, { useEffect } from 'react';
import { View } from 'react-native';
import Svg, {
  Defs,
  RadialGradient,
  Stop,
  Ellipse,
  Path,
  Circle,
  Rect,
  Text as SvgText,
  G,
} from 'react-native-svg';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  useAnimatedProps,
  withRepeat,
  withSequence,
  withTiming,
  withDelay,
  Easing,
} from 'react-native-reanimated';
import { c } from '../theme';
import type { Mood, NemoProp } from '../lib/types';

export type { Mood, NemoProp };

const AEllipse = Animated.createAnimatedComponent(Ellipse);
const ACircle = Animated.createAnimatedComponent(Circle);

const MOUTH: Record<Mood, string> = {
  happy: 'M91 137 Q100 146 109 137',
  thinking: 'M94 140 Q100 138 106 140',
  concerned: 'M91 144 Q100 136 109 144',
  celebrate: 'M87 133 Q100 156 113 133 Z',
  sleepy: 'M95 140 Q100 143 105 140',
  curious: 'M94 139 Q102 142 107 136',
  listening: 'M94 139 Q100 144 106 139',
  speaking: 'M92 138 Q100 144 108 138',
  confused: 'M90 141 Q95 137 100 141 Q105 145 110 140',
};

const BROW: Record<Mood, [number, number]> = {
  happy: [0, 0],
  thinking: [-12, 12],
  concerned: [15, -15],
  celebrate: [-8, 8],
  sleepy: [6, -6],
  curious: [-14, 4],
  listening: [-8, 8],
  speaking: [-4, 4],
  confused: [-16, 16],
};

interface NemoProps {
  mood?: Mood;
  size?: number;
  wave?: boolean;
  prop?: NemoProp;
  lookX?: number; // -1 to 1
  lookY?: number; // -1 to 1
  reducedMotion?: boolean;
}

export function Nemo({
  mood = 'happy',
  size = 200,
  wave = false,
  prop = 'none',
  lookX = 0,
  lookY = 0,
  reducedMotion = false,
}: NemoProps) {
  const breathe = useSharedValue(0);
  const blink = useSharedValue(1);
  const hop = useSharedValue(0);
  const arm = useSharedValue(0);
  const speakMouth = useSharedValue(0);
  const tilt = useSharedValue(0);
  const lx = useSharedValue(0);
  const ly = useSharedValue(0);
  const floatProp = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion) {
      breathe.value = 0;
      blink.value = 1;
      floatProp.value = 0;
      return;
    }
    breathe.value = withRepeat(
      withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
    blink.value = withRepeat(
      withDelay(
        2600,
        withSequence(withTiming(0.08, { duration: 85 }), withTiming(1, { duration: 115 }))
      ),
      -1
    );
    floatProp.value = withRepeat(
      withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
  }, [reducedMotion]);

  useEffect(() => {
    if (reducedMotion) {
      hop.value = 0;
      speakMouth.value = 0;
      tilt.value = mood === 'listening' ? -6 : mood === 'curious' ? 5 : 0;
      return;
    }

    hop.value =
      mood === 'celebrate'
        ? withRepeat(
            withSequence(withTiming(-14, { duration: 220 }), withTiming(0, { duration: 220 })),
            -1
          )
        : withTiming(0, { duration: 200 });

    speakMouth.value =
      mood === 'speaking'
        ? withRepeat(
            withSequence(withTiming(1, { duration: 160 }), withTiming(0.15, { duration: 160 })),
            -1,
            true
          )
        : withTiming(0, { duration: 120 });

    tilt.value = withTiming(
      mood === 'listening' ? -6 : mood === 'curious' || mood === 'confused' ? 5 : 0,
      { duration: 240 }
    );
  }, [mood, reducedMotion]);

  useEffect(() => {
    if (reducedMotion) {
      arm.value = wave ? -18 : 0;
      return;
    }
    arm.value = wave
      ? withRepeat(
          withSequence(withTiming(-24, { duration: 240 }), withTiming(8, { duration: 240 })),
          -1,
          true
        )
      : withTiming(0, { duration: 200 });
  }, [wave, reducedMotion]);

  useEffect(() => {
    const clampedX = Math.max(-1, Math.min(1, lookX)) * 3.5;
    const clampedY = Math.max(-1, Math.min(1, lookY)) * 3;
    lx.value = withTiming(clampedX, { duration: reducedMotion ? 0 : 180 });
    ly.value = withTiming(clampedY, { duration: reducedMotion ? 0 : 180 });
  }, [lookX, lookY, reducedMotion]);

  const bodyStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: hop.value },
      { rotate: `${tilt.value}deg` },
      { scaleY: 1 + breathe.value * 0.03 },
      { scaleX: 1 - breathe.value * 0.015 },
    ],
  }));

  const armWrapStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${arm.value}deg` }],
  }));

  const propFloatStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -floatProp.value * 4 }],
  }));

  const baseEyeRy = mood === 'sleepy' ? 2 : mood === 'listening' ? 13 : 11;
  const eyeLProps = useAnimatedProps(() => ({
    cx: 76 + lx.value,
    cy: 108 + ly.value,
    ry: baseEyeRy * blink.value,
  }));
  const eyeRProps = useAnimatedProps(() => ({
    cx: 124 + lx.value,
    cy: 108 + ly.value,
    ry: baseEyeRy * blink.value,
  }));
  const glintLProps = useAnimatedProps(() => ({
    cx: 80 + lx.value,
    cy: 103 + ly.value,
    opacity: mood === 'sleepy' ? 0 : 1,
  }));
  const glintRProps = useAnimatedProps(() => ({
    cx: 128 + lx.value,
    cy: 103 + ly.value,
    opacity: mood === 'sleepy' ? 0 : 1,
  }));
  const speakMouthProps = useAnimatedProps(() => ({
    ry: 2 + speakMouth.value * 6,
  }));

  const [bl, br] = BROW[mood];
  const effectiveProp: NemoProp =
    prop !== 'none'
      ? prop
      : mood === 'celebrate'
      ? 'confetti'
      : mood === 'sleepy'
      ? 'zzz'
      : mood === 'thinking'
      ? 'magnifier'
      : 'none';

  return (
    <Animated.View style={[{ width: size, height: size, position: 'relative' }, bodyStyle]}>
      <Svg width={size} height={size} viewBox="0 0 200 200">
        <Defs>
          <RadialGradient id="nemoBody" cx="40%" cy="30%" r="80%">
            <Stop offset="0" stopColor="#8FF5E0" />
            <Stop offset="0.55" stopColor={c.teal} />
            <Stop offset="1" stopColor="#12BFA3" />
          </RadialGradient>
          <RadialGradient id="jarGlass" cx="35%" cy="30%" r="80%">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.9" />
            <Stop offset="1" stopColor="#D6F5EE" stopOpacity="0.7" />
          </RadialGradient>
        </Defs>

        {/* Ground shadow */}
        <Ellipse cx="100" cy="186" rx="52" ry="7" fill="#14312B" opacity="0.08" />

        {/* Feet */}
        <Ellipse cx="68" cy="176" rx="14" ry="9" fill="#18CDB0" />
        <Ellipse cx="132" cy="176" rx="14" ry="9" fill="#18CDB0" />

        {/* Left arm */}
        <Ellipse cx="30" cy="132" rx="11" ry="17" fill="#18CDB0" />

        {/* Static right arm when not waving */}
        {!wave && <Ellipse cx="170" cy="130" rx="11" ry="17" fill="#18CDB0" />}

        {/* Main blob body */}
        <Ellipse cx="100" cy="112" rx="72" ry="68" fill="url(#nemoBody)" />

        {/* Glossy highlight */}
        <Ellipse cx="66" cy="62" rx="22" ry="10" fill="#fff" opacity="0.55" rotation={-30} origin="66, 62" />
        <Circle cx="48" cy="79" r="5" fill="#fff" opacity="0.45" />

        {/* Cheeks */}
        <Ellipse cx="52" cy="128" rx="14" ry="9" fill={c.cheek} opacity="0.85" />
        <Ellipse cx="148" cy="128" rx="14" ry="9" fill={c.cheek} opacity="0.85" />

        {/* Brows */}
        <Path
          d="M64 88 Q74 82 84 88"
          stroke="#0FA58C"
          strokeWidth="3.2"
          fill="none"
          strokeLinecap="round"
          transform={`rotate(${bl} 74 88)`}
        />
        <Path
          d="M116 88 Q126 82 136 88"
          stroke="#0FA58C"
          strokeWidth="3.2"
          fill="none"
          strokeLinecap="round"
          transform={`rotate(${br} 126 88)`}
        />

        {/* Eyes */}
        <AEllipse rx={mood === 'listening' ? 12 : 11} animatedProps={eyeLProps} fill="#2A1A17" />
        <AEllipse rx={mood === 'listening' ? 12 : 11} animatedProps={eyeRProps} fill="#2A1A17" />
        <ACircle r="3.6" fill="#fff" animatedProps={glintLProps} />
        <ACircle r="3.6" fill="#fff" animatedProps={glintRProps} />

        {/* Mouth */}
        {mood === 'speaking' ? (
          <AEllipse cx="100" cy="140" rx="7.5" animatedProps={speakMouthProps} fill="#7A2E3A" />
        ) : (
          <Path
            d={MOUTH[mood]}
            stroke="#5A2E2A"
            strokeWidth="3.2"
            fill={mood === 'celebrate' ? '#7A2E3A' : 'none'}
            strokeLinecap="round"
          />
        )}

        {/* Prop: Coin Jar */}
        {effectiveProp === 'jar' && (
          <G>
            <Rect x="72" y="130" width="56" height="52" rx="14" fill="url(#jarGlass)" stroke="#8ADCCB" strokeWidth="2" />
            <Rect x="77" y="121" width="46" height="11" rx="5" fill={c.sun} stroke="#D9A923" strokeWidth="1.5" />
            <Rect x="91" y="124" width="18" height="3" rx="1.5" fill="#9E740B" />
            <Circle cx="90" cy="166" r="8" fill={c.sun} />
            <Circle cx="107" cy="169" r="8" fill="#FFC830" />
            <Circle cx="100" cy="157" r="8" fill={c.sun} />
            <Rect x="82" y="143" width="36" height="20" rx="6" fill="#FFFCF8" />
            <Circle cx="100" cy="153" r="6" fill={c.cheek} />
            {/* Cute hugging paws */}
            <Ellipse cx="68" cy="152" rx="11" ry="9" fill="#18CDB0" />
            <Ellipse cx="132" cy="152" rx="11" ry="9" fill="#18CDB0" />
            <Circle cx="30" cy="155" r="3" fill={c.sun} />
            <Circle cx="170" cy="60" r="3.5" fill={c.sun} />
          </G>
        )}

        {/* Prop: Magnifier */}
        {effectiveProp === 'magnifier' && (
          <G>
            <Circle cx="152" cy="112" r="18" fill="#E4FAF5" fillOpacity="0.55" stroke="#14312B" strokeWidth="4" />
            <Path d="M143 105 Q148 99 156 101" stroke="#fff" strokeWidth="2.5" fill="none" strokeLinecap="round" />
            <Path d="M164 126 L178 142" stroke="#14312B" strokeWidth="6" strokeLinecap="round" />
          </G>
        )}

        {/* Prop: Confetti */}
        {effectiveProp === 'confetti' && (
          <G>
            <Circle cx="24" cy="46" r="4" fill={c.sun} />
            <Circle cx="176" cy="42" r="4.5" fill={c.coral} />
            <Rect x="166" y="72" width="7" height="7" rx="2" fill={c.sun} transform="rotate(20 166 72)" />
            <Rect x="28" y="76" width="7" height="7" rx="2" fill={c.teal} transform="rotate(-25 28 76)" />
            <Circle cx="100" cy="22" r="3.5" fill={c.cheek} />
            <Circle cx="52" cy="28" r="3" fill={c.green} />
            <Circle cx="148" cy="26" r="3" fill={c.sun} />
          </G>
        )}

        {/* Wave accent lines */}
        {wave && (
          <G>
            <Path d="M174 74 L182 60" stroke={c.sun} strokeWidth="4" strokeLinecap="round" />
            <Path d="M182 84 L194 76" stroke={c.sun} strokeWidth="4" strokeLinecap="round" />
            <Path d="M162 68 L166 54" stroke={c.sun} strokeWidth="4" strokeLinecap="round" />
          </G>
        )}
      </Svg>

      {/* Animated waving arm overlay (positioned accurately in % so it scales cleanly at any size) */}
      {wave && (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              left: size * 0.74,
              top: size * 0.44,
              width: size * 0.16,
              height: size * 0.24,
            },
            armWrapStyle,
          ]}
        >
          <Svg width="100%" height="100%" viewBox="0 0 32 48">
            <Ellipse cx="16" cy="24" rx="11" ry="20" fill="#18CDB0" />
          </Svg>
        </Animated.View>
      )}

      {/* Floating Zzz overlay */}
      {effectiveProp === 'zzz' && (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              right: size * 0.04,
              top: size * 0.05,
              width: size * 0.3,
              height: size * 0.25,
            },
            propFloatStyle,
          ]}
        >
          <Svg width="100%" height="100%" viewBox="0 0 60 50">
            <SvgText x="8" y="38" fill={c.tealDeep} fontSize="14" fontWeight="800">
              z
            </SvgText>
            <SvgText x="22" y="26" fill={c.tealDeep} fontSize="18" fontWeight="800">
              z
            </SvgText>
            <SvgText x="38" y="16" fill={c.tealDeep} fontSize="22" fontWeight="800">
              Z
            </SvgText>
          </Svg>
        </Animated.View>
      )}
    </Animated.View>
  );
}
