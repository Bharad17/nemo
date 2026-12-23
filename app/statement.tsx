import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { StatementFlow } from '../src/components/StatementFlow';
import { Screen } from '../src/components/UI';
import { c, s, t } from '../src/theme';
import { tapLight } from '../src/lib/haptics';

export default function StatementScreen() {
  const router = useRouter();

  return (
    <Screen>
      <View style={st.header}>
        <Pressable
          onPress={() => {
            tapLight();
            router.back();
          }}
          style={st.back}
        >
          <Ionicons name="arrow-back" size={20} color={c.ink} />
        </Pressable>
        <Text style={t.heading}>Bank statement upload</Text>
        <View style={{ width: 38 }} />
      </View>

      <View style={st.body}>
        <StatementFlow
          onDone={() => router.back()}
          onManualFallback={() => router.replace('/(tabs)/money?segment=expenses')}
        />
      </View>
    </Screen>
  );
}

const st = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: s(5),
    paddingVertical: s(3),
  },
  back: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    paddingHorizontal: s(5),
    paddingBottom: s(6),
  },
});
