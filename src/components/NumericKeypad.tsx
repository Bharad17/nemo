import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { c, r, s, t } from '../theme';
import { tapLight } from '../lib/haptics';

interface NumericKeypadProps {
  value: string;
  onChange: (next: string) => void;
  prefix?: string;
}

const KEYS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['.', '0', '⌫'],
];

export function NumericKeypad({ value, onChange, prefix = '₹' }: NumericKeypadProps) {
  const press = (key: string) => {
    tapLight();
    if (key === '⌫') {
      onChange(value.length <= 1 ? '' : value.slice(0, -1));
      return;
    }
    if (key === '.') {
      if (value.includes('.')) return;
      onChange(value === '' ? '0.' : `${value}.`);
      return;
    }
    if (value.includes('.') && value.split('.')[1]?.length >= 2) return;
    if (value === '0') {
      onChange(key);
      return;
    }
    if (value.length >= 9) return;
    onChange(`${value}${key}`);
  };

  return (
    <View style={st.wrap}>
      <View style={st.displayBox}>
        <Text style={[t.display, st.displayTxt]}>
          {prefix}
          {value || '0'}
        </Text>
      </View>
      <View style={st.grid}>
        {KEYS.map((row, rIdx) => (
          <View key={rIdx} style={st.row}>
            {row.map((k) => (
              <Pressable
                key={k}
                onPress={() => press(k)}
                style={({ pressed }) => [st.key, pressed && st.keyPressed]}
              >
                <Text style={st.keyTxt}>{k}</Text>
              </Pressable>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: {
    marginBottom: s(3),
  },
  displayBox: {
    backgroundColor: c.card,
    borderRadius: r.md,
    borderWidth: 1,
    borderColor: c.line,
    paddingVertical: s(3),
    paddingHorizontal: s(4),
    alignItems: 'center',
    marginBottom: s(2.5),
  },
  displayTxt: {
    fontVariant: ['tabular-nums'],
    fontSize: 34,
  },
  grid: {
    gap: s(1.5),
  },
  row: {
    flexDirection: 'row',
    gap: s(1.5),
  },
  key: {
    flex: 1,
    backgroundColor: c.card,
    borderRadius: r.sm,
    borderWidth: 1,
    borderColor: c.line,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyPressed: {
    backgroundColor: c.mint,
    borderColor: c.tealDeep,
  },
  keyTxt: {
    fontSize: 20,
    fontWeight: '700',
    color: c.ink,
  },
});
